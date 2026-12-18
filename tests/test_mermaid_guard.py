from services.mermaid_guard import fallback_flowchart, reconcile_node_ids, sanitize_mermaid


def test_normalizes_graph_header_and_strips_dangerous_lines():
    raw = '''```mermaid
%%{init: {"securityLevel":"loose"}}%%
graph LR
  A["Start (go)"] --> B{"Decide?"}
  B -->|"Yes"| C[<b>Do</b> it]
  click A callback
  style A fill:#f00
```'''
    r = sanitize_mermaid(raw)
    assert not r.fell_back
    assert r.code.startswith("flowchart LR")
    for banned in ("init", "click", "style", "<b>", "securityLevel"):
        assert banned not in r.code
    assert 'C["Do it"]' in r.code
    assert 'B -->|"Yes"| C' in r.code
    assert r.node_ids == ["A", "B", "C"]


def test_is_deterministic_and_idempotent():
    raw = 'flowchart TD\nA["x"] --> B["y"]\nB --> C["z"]'
    once = sanitize_mermaid(raw)
    assert once.code == sanitize_mermaid(raw).code
    assert sanitize_mermaid(once.code).code == once.code


def test_ids_are_made_safe_and_unique():
    r = sanitize_mermaid('flowchart TD\nstep_1["a"] --> end["b"]\nstep1["c"] --> end')
    assert all(i.isalnum() for i in r.node_ids)
    assert len(set(r.node_ids)) == len(r.node_ids)
    assert "end" not in [i.lower() for i in r.node_ids]


def test_labels_cannot_break_out_of_quotes():
    r = sanitize_mermaid('flowchart TD\nA["say `x` | {y} <i>hi</i> ;"] --> B["ok"]')
    label_line = r.code.splitlines()[1]
    assert label_line.count('"') == 2
    assert not any(ch in label_line for ch in "`|{}<>;")


def test_non_flowchart_or_too_small_falls_back():
    assert sanitize_mermaid("sequenceDiagram\nA->>B: hi").fell_back
    assert sanitize_mermaid("flowchart TD\nA").fell_back
    assert sanitize_mermaid("").fell_back
    assert sanitize_mermaid("just words").fell_back


def test_too_many_nodes_falls_back():
    body = "\n".join(f'N{i}["n"] --> N{i+1}["n"]' for i in range(40))
    assert sanitize_mermaid("flowchart TD\n" + body).fell_back


def test_fallback_is_a_valid_chain():
    f = fallback_flowchart("Topic", ["One", "Two", "Three"])
    assert f.fell_back and f.node_ids == ["A", "B", "C", "D"]
    again = sanitize_mermaid(f.code)
    assert not again.fell_back and again.node_ids == f.node_ids


def test_reconcile_uses_given_then_labels_then_order():
    ids = ["A", "B", "C", "D", "E"]
    labels = {"A": "Top", "B": "Node 1: x", "C": "Node 2: y", "D": "side", "E": "Node 4: z"}
    out = reconcile_node_ids(ids, labels, [["B", "ghost"], [], [], []])
    assert out[0] == ["B"]
    assert out[1] == ["C", "D"]          # D follows C in diagram order
    assert out[3] == ["E"]
    flat = [n for group in out for n in group]
    assert "A" not in flat and sorted(flat) == ["B", "C", "D", "E"]
