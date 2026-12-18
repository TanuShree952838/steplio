"""Deterministic Mermaid sanitizer and validator.

LLM-written diagrams fail in boring ways (unquoted parentheses, ``graph``
instead of ``flowchart``, ids with underscores) and, worse, can carry directives
that change Mermaid's behaviour (``%%{init}%%``, ``click`` callbacks, raw HTML).

Rather than patching strings, this module *parses* the flowchart subset we
rely on and *re-emits* it in one canonical, safe form:

    flowchart TD
        A["Label"]
        B{"Label"}
        A --> B
        B -->|"Yes"| C

Anything it cannot parse is dropped; if too little survives, the caller gets a
deterministic fallback diagram built from the milestone titles. The same input
always yields the same output.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

MAX_NODES = 24
MAX_EDGES = 40
MAX_LABEL = 64
MAX_SOURCE_CHARS = 6_000

_DIRECTIONS = {"TD", "TB", "LR", "RL", "BT"}
_RESERVED = {"end", "graph", "flowchart", "subgraph", "style", "class", "click",
             "default", "linkstyle", "classdef", "direction"}

# opener -> (closer, canonical open, canonical close)
_SHAPES = {
    "([": ("])", "([", "])"),
    "((": ("))", "((", "))"),
    "[[": ("]]", "[[", "]]"),
    "[": ("]", "[", "]"),
    "(": (")", "(", ")"),
    "{": ("}", "{", "}"),
}

_HEADER_RE = re.compile(r"^\s*(?:flowchart|graph)\s*([A-Za-z]{2})?\s*;?\s*$", re.I)
_ID_RE = re.compile(r"[A-Za-z][A-Za-z0-9_]*")
_EDGE_RE = re.compile(r"(-\.->|==>|-->|---|--[xo])")
_PIPE_LABEL_RE = re.compile(r'\|\s*"?([^|"]*)"?\s*\|')
_TEXT_EDGE_RE = re.compile(r"--\s+([^\-<>|]+?)\s+-->")
_DROP_PREFIXES = ("%%", "click ", "style ", "classdef ", "class ", "linkstyle ",
                  "subgraph", "end", "direction ", "accdescr", "acctitle")


@dataclass
class MermaidResult:
    code: str
    node_ids: list[str] = field(default_factory=list)
    labels: dict[str, str] = field(default_factory=dict)
    fell_back: bool = False
    dropped_lines: int = 0


@dataclass
class _Node:
    label: str = ""
    shape: str = "["


def clean_label(text: str) -> str:
    """Strip everything that can break or abuse a quoted Mermaid label."""
    text = re.sub(r"<[^>]*>", "", text)
    text = re.sub(r'["`<>\\|{};]', " ", text)
    text = text.replace("[", "(").replace("]", ")")
    text = re.sub(r"\s+", " ", text).strip()
    return text[:MAX_LABEL]


def _safe_id(raw: str, taken: set[str]) -> str:
    base = re.sub(r"[^A-Za-z0-9]", "", raw) or "N"
    if base.lower() in _RESERVED or not base[0].isalpha():
        base = f"N{base}"
    candidate, n = base, 2
    while candidate in taken:
        candidate = f"{base}{n}"
        n += 1
    return candidate


def _parse_node(stmt: str, pos: int):
    """Parse ``ID`` or ``ID<shape>label<close>`` at ``pos``. Return (id, label, shape, new_pos)."""
    m = _ID_RE.match(stmt, pos)
    if not m:
        return None
    node_id, pos = m.group(0), m.end()
    rest = stmt[pos:]
    stripped = rest.lstrip()
    for opener in sorted(_SHAPES, key=len, reverse=True):
        if stripped.startswith(opener):
            closer = _SHAPES[opener][0]
            body_start = pos + (len(rest) - len(stripped)) + len(opener)
            body = stmt[body_start:]
            if body.lstrip().startswith('"'):
                q0 = body.index('"')
                q1 = body.find('"', q0 + 1)
                if q1 < 0:
                    return None
                label = body[q0 + 1:q1]
                tail = body[q1 + 1:].lstrip()
                if not tail.startswith(closer):
                    return None
                end = body_start + (len(body) - len(tail)) + len(closer)
            else:
                idx = body.find(closer)
                if idx < 0:
                    return None
                label = body[:idx]
                end = body_start + idx + len(closer)
            return node_id, label, opener, end
    return node_id, None, None, pos


def _parse_statement(stmt: str):
    """Parse a chain like ``A["x"] -->|"y"| B --> C``. Return (nodes, edges) or None."""
    nodes: list[tuple[str, str | None, str | None]] = []
    edges: list[tuple[str, str, str, str]] = []
    pos, prev = 0, None
    while True:
        while pos < len(stmt) and stmt[pos].isspace():
            pos += 1
        parsed = _parse_node(stmt, pos)
        if not parsed:
            return None
        node_id, label, shape, pos = parsed
        nodes.append((node_id, label, shape))
        if prev is not None:
            edges.append((prev[0], node_id, prev[1], prev[2]))
        while pos < len(stmt) and stmt[pos].isspace():
            pos += 1
        if pos >= len(stmt):
            return nodes, edges
        text_edge = _TEXT_EDGE_RE.match(stmt, pos)
        if text_edge:
            prev = (node_id, "-->", text_edge.group(1))
            pos = text_edge.end()
            continue
        op = _EDGE_RE.match(stmt, pos)
        if not op:
            return None
        pos = op.end()
        while pos < len(stmt) and stmt[pos].isspace():
            pos += 1
        pipe = _PIPE_LABEL_RE.match(stmt, pos)
        elabel = ""
        if pipe:
            elabel = pipe.group(1)
            pos = pipe.end()
        canonical = {"-.->": "-.->", "==>": "==>", "---": "---"}.get(op.group(1), "-->")
        prev = (node_id, canonical, elabel)


def sanitize_mermaid(raw: str) -> MermaidResult:
    """Return a safe canonical flowchart, or ``fell_back=True`` with empty code."""
    text = (raw or "")[:MAX_SOURCE_CHARS]
    text = re.sub(r"^```[a-zA-Z]*\s*|\s*```\s*$", "", text.strip())
    text = re.sub(r"%%\{.*?\}%%", "", text, flags=re.S)       # init directives
    text = text.replace("\\n", "\n").replace("\r", "")

    direction = "TD"
    nodes: dict[str, _Node] = {}
    order: list[str] = []
    edges: list[tuple[str, str, str, str]] = []
    rename: dict[str, str] = {}
    taken: set[str] = set()
    dropped = 0
    header_seen = False

    def ident(raw_id: str) -> str:
        if raw_id not in rename:
            rename[raw_id] = _safe_id(raw_id, taken)
            taken.add(rename[raw_id])
        return rename[raw_id]

    for line in text.split("\n"):
        line = line.strip().rstrip(";").strip()
        if not line:
            continue
        header = _HEADER_RE.match(line)
        if header and not header_seen:
            header_seen = True
            d = (header.group(1) or "TD").upper()
            direction = d if d in _DIRECTIONS else "TD"
            continue
        if not header_seen:
            return MermaidResult(code="", fell_back=True)  # not a flowchart at all
        if line.lower().startswith(_DROP_PREFIXES):
            dropped += 1
            continue
        parsed = _parse_statement(line)
        if not parsed:
            dropped += 1
            continue
        for raw_id, label, shape in parsed[0]:
            nid = ident(raw_id)
            node = nodes.setdefault(nid, _Node())
            if nid not in order:
                order.append(nid)
            if label is not None:
                node.label = clean_label(label)
                node.shape = shape or "["
        for src, dst, op, elabel in parsed[1]:
            edges.append((ident(src), ident(dst), op, clean_label(elabel)))

    if not 2 <= len(nodes) <= MAX_NODES or not edges or len(edges) > MAX_EDGES:
        return MermaidResult(code="", fell_back=True, dropped_lines=dropped)

    lines = [f"flowchart {direction}"]
    labels: dict[str, str] = {}
    for nid in order:
        n = nodes[nid]
        label = n.label or nid
        labels[nid] = label
        _, o, c = _SHAPES[n.shape]
        lines.append(f'    {nid}{o}"{label}"{c}')
    seen: set[tuple[str, str, str, str]] = set()
    for src, dst, op, elabel in edges:
        if (src, dst, op, elabel) in seen:
            continue
        seen.add((src, dst, op, elabel))
        mid = f'{op}|"{elabel}"|' if elabel else op
        lines.append(f"    {src} {mid} {dst}")
    return MermaidResult(code="\n".join(lines), node_ids=order, labels=labels, dropped_lines=dropped)


def fallback_flowchart(title: str, milestone_titles: list[str]) -> MermaidResult:
    """Deterministic chain diagram used when the model's diagram is unusable."""
    ids = [chr(ord("A") + i) for i in range(min(len(milestone_titles) + 1, 10))]
    labels = {ids[0]: clean_label(title) or "Topic"}
    for i, t in enumerate(milestone_titles[: len(ids) - 1], start=1):
        labels[ids[i]] = clean_label(f"Node {i}: {t}")
    lines = ["flowchart TD"] + [f'    {i}["{labels[i]}"]' for i in ids]
    lines += [f"    {a} --> {b}" for a, b in zip(ids, ids[1:])]
    return MermaidResult(code="\n".join(lines), node_ids=ids, labels=labels, fell_back=True)


def reconcile_node_ids(
    node_ids: list[str],
    labels: dict[str, str],
    given: list[list[str]],
) -> list[list[str]]:
    """Map every non-overview node to exactly one milestone, deterministically.

    1. Trust the model's ``node_ids`` where they exist in the diagram and are unique.
    2. Otherwise use ``Node N:`` prefixes in labels.
    3. Spread whatever is left over the milestones in order.
    The first node is the overview and stays unowned (always visible).
    """
    n = len(given)
    valid = set(node_ids)
    overview = node_ids[0] if node_ids else None
    owner: dict[str, int] = {}
    for i, ids in enumerate(given):
        for nid in ids:
            if nid in valid and nid != overview and nid not in owner:
                owner[nid] = i
    for nid in node_ids:
        if nid in owner or nid == overview:
            continue
        m = re.match(r"\s*node\s+(\d+)\b", labels.get(nid, ""), re.I)
        if m and 1 <= int(m.group(1)) <= n:
            owner[nid] = int(m.group(1)) - 1
    rest = [nid for nid in node_ids if nid not in owner and nid != overview]
    if rest:
        # continue in diagram order: a leftover node joins the milestone of the
        # nearest owned node before it (or the first milestone).
        current = 0
        for nid in node_ids:
            if nid in owner:
                current = owner[nid]
            elif nid != overview:
                owner[nid] = current
    result: list[list[str]] = [[] for _ in range(n)]
    for nid in node_ids:
        if nid in owner:
            result[owner[nid]].append(nid)
    return result
