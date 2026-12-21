// Encodes timestamped JPEG frames (+ optional WAV voiceover) into an H.264 / AAC MP4 with Apple's own encoder,
// so no ffmpeg is needed:   swiftc -O encode_video.swift -o encode_video && ./encode_video manifest.json out.mp4 [audio.wav]
import Foundation
import AVFoundation
import ImageIO
import CoreVideo
import CoreGraphics

struct Frame: Decodable { let path: String; let t: Double }
struct Manifest: Decodable { let fps: Int; let width: Int; let height: Int; let duration: Double; let frames: [Frame] }

let args = CommandLine.arguments
guard args.count >= 3 else { print("usage: encode_video manifest.json out.mp4 [audio.wav]"); exit(2) }
let man = try JSONDecoder().decode(Manifest.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let outURL = URL(fileURLWithPath: args[2])
try? FileManager.default.removeItem(at: outURL)

let writer = try AVAssetWriter(outputURL: outURL, fileType: .mp4)
let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: man.width, AVVideoHeightKey: man.height,
    AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 5_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
                                      AVVideoMaxKeyFrameIntervalKey: man.fps * 2],
])
vIn.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: vIn, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: man.width, kCVPixelBufferHeightKey as String: man.height])
writer.add(vIn)

var aIn: AVAssetWriterInput? = nil
var aOut: AVAssetReaderTrackOutput? = nil
var reader: AVAssetReader? = nil
if args.count > 3 {
    let asset = AVURLAsset(url: URL(fileURLWithPath: args[3]))
    if let track = asset.tracks(withMediaType: .audio).first {
        let r = try AVAssetReader(asset: asset)
        let o = AVAssetReaderTrackOutput(track: track, outputSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1])
        r.add(o)
        let i = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 96_000])
        i.expectsMediaDataInRealTime = false
        writer.add(i)
        reader = r; aOut = o; aIn = i
    }
}

func pixelBuffer(for path: String) -> CVPixelBuffer? {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil), let pool = adaptor.pixelBufferPool else { return nil }
    var pbOpt: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pbOpt)
    guard let pb = pbOpt else { return nil }
    CVPixelBufferLockBaseAddress(pb, [])
    defer { CVPixelBufferUnlockBaseAddress(pb, []) }
    guard let ctx = CGContext(data: CVPixelBufferGetBaseAddress(pb), width: man.width, height: man.height, bitsPerComponent: 8,
                              bytesPerRow: CVPixelBufferGetBytesPerRow(pb), space: CGColorSpace(name: CGColorSpace.sRGB)!,
                              bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) else { return nil }
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: man.width, height: man.height))
    return pb
}

writer.startWriting()
writer.startSession(atSourceTime: .zero)
reader?.startReading()

let group = DispatchGroup()
let total = Int(man.duration * Double(man.fps))
var idx = 0, cur = 0, curBuf: CVPixelBuffer? = nil
group.enter()
vIn.requestMediaDataWhenReady(on: DispatchQueue(label: "video")) {
    while vIn.isReadyForMoreMediaData {
        if idx >= total { vIn.markAsFinished(); group.leave(); return }
        let t = Double(idx) / Double(man.fps)
        var j = cur
        while j + 1 < man.frames.count && man.frames[j + 1].t <= t { j += 1 }
        if j != cur || curBuf == nil { cur = j; curBuf = pixelBuffer(for: man.frames[j].path) }
        if let b = curBuf { adaptor.append(b, withPresentationTime: CMTime(value: CMTimeValue(idx), timescale: CMTimeScale(man.fps))) }
        idx += 1
    }
}
if let aIn = aIn, let aOut = aOut {
    group.enter()
    aIn.requestMediaDataWhenReady(on: DispatchQueue(label: "audio")) {
        while aIn.isReadyForMoreMediaData {
            if let sb = aOut.copyNextSampleBuffer() { aIn.append(sb) } else { aIn.markAsFinished(); group.leave(); return }
        }
    }
}
group.wait()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }
sem.wait()
if writer.status != .completed { print("FAILED:", writer.error?.localizedDescription ?? "unknown"); exit(1) }
print("OK", args[2])
