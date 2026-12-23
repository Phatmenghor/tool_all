import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioWaveAssist } from "@/components/tools/audio-wave";
import { barsOf, computePeaks, dragEnd, dragMove, dragStart, formatPrecise } from "@/lib/audio-wave";

describe("audio wave helpers", () => {
  it("finds the loudest part of each slice and scales to the loudest", () => {
    const quiet = new Float32Array(100).fill(0.1);
    const loud = new Float32Array(100).fill(-0.5);
    const peaks = computePeaks([Float32Array.from([...quiet, ...loud])], 2);
    expect(Array.from(peaks)).toEqual([expect.closeTo(0.2, 5), 1]);
    expect(barsOf(peaks, 4)).toHaveLength(4);
    expect(Array.from(computePeaks([new Float32Array(10)], 3))).toEqual([0, 0, 0]);
  });

  it("writes times with one decimal only when needed", () => {
    expect(formatPrecise(2.4)).toBe("0:02.4");
    expect(formatPrecise(75)).toBe("1:15");
    expect(formatPrecise(3725.5)).toBe("1:02:05.5");
  });

  it("keeps the part inside the limits while dragging", () => {
    const r = { minLen: 1, maxLen: 40 };
    expect(dragStart(9.8, 10, r)).toEqual([9, 10]);
    expect(dragStart(-5, 100, r)).toEqual([60, 100]); // never longer than 40 s
    expect(dragEnd(2, 5, 60, r)).toEqual([5, 6]);
    expect(dragEnd(99, 5, 60, r)).toEqual([5, 45]);
    expect(dragMove(58, 10, 20, 60)).toEqual([50, 60]);
    expect(dragMove(-3, 10, 20, 60)).toEqual([0, 10]);
  });
});

describe("AudioWaveAssist", () => {
  beforeEach(() => {
    class FakeContext {
      decodeAudioData = async () => ({
        duration: 20,
        numberOfChannels: 1,
        getChannelData: () => Float32Array.from({ length: 2000 }, (_, i) => Math.sin(i / 20)),
      });
      close = async () => undefined;
    }
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const file = (name = "a.mp3") => new File([new Uint8Array(8)], name, { type: "audio/mpeg" });

  it("shows the wave at once and moves the kept part with the keyboard", async () => {
    const onChange = vi.fn();
    render(<AudioWaveAssist slug="audio-trimmer-cutter" files={[file()]} values={{ start: "0:02", end: "0:10" }} onChange={onChange} />);
    expect(screen.queryByText(/Pick on the/)).toBeNull();
    await waitFor(() => expect(screen.getByTestId("wave-range").textContent).toContain("0:02"));
    expect(screen.getByTestId("wave-range").textContent).toContain("0:10");
    expect(screen.getByTestId("wave-range").textContent).toContain("keep 8 s");
    fireEvent.keyDown(screen.getByTestId("wave-handle-end"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith({ start: "0:02", end: "0:10.1" });
    fireEvent.keyDown(screen.getByTestId("wave-handle-start"), { key: "ArrowLeft", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ start: "0:01", end: "0:10" });
  });

  it("stores the ringtone length and never allows more than 40 seconds", async () => {
    const onChange = vi.fn();
    render(<AudioWaveAssist slug="audio-ringtone-maker" files={[file()]} values={{ start: "0:00" }} onChange={onChange} />);
    await waitFor(() => expect(screen.getByTestId("wave-range").textContent).toContain("keep 20 s")); // 30 s wanted, the file has 20
    fireEvent.keyDown(screen.getByTestId("wave-handle-end"), { key: "ArrowLeft", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ start: "0:00", length: 19 });
  });

  it("only plays the sound on tools that change the whole file", async () => {
    render(<AudioWaveAssist slug="audio-speed-pitch-changer" files={[file()]} values={{}} onChange={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("wave-time").textContent).toContain("0:20"));
    expect(screen.queryByTestId("wave-handle-start")).toBeNull();
    expect(screen.getByTestId("wave-play")).toBeTruthy();
  });

  it("lists every clip of the Merger in order and lets other tools switch file", () => {
    const { unmount } = render(
      <AudioWaveAssist slug="audio-merger-joiner" files={[file("one.mp3"), file("two.mp3")]} values={{}} onChange={() => undefined} />,
    );
    expect(screen.getAllByTestId("audio-wave")).toHaveLength(2);
    expect(screen.getByText("1. one.mp3")).toBeTruthy();
    unmount();
    render(
      <AudioWaveAssist slug="audio-format-converter" files={[file("one.mp3"), file("two.mp3")]} values={{}} onChange={() => undefined} />,
    );
    expect(screen.getAllByTestId("audio-wave")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "two.mp3" }));
    expect(screen.getAllByTestId("audio-wave")).toHaveLength(1);
  });
});

describe("one part for each file", () => {
  it("batch gives every file its own part, and untouched files the defaults", async () => {
    const { withBatch } = await import("@/tools/client/shared/batch");
    const { FileOut } = await import("@/tools/client/shared/report");
    const seen: Record<string, unknown>[] = [];
    const engine = withBatch(async (input) => {
      seen.push(input.options);
      return new FileOut(new Blob(["x"]), `${input.files![0].name}.wav`, {});
    });
    const a = new File(["a"], "a.mp3"),
      b = new File(["b"], "b.mp3");
    await engine({
      text: "",
      files: [a, b],
      options: { start: "0:09", end: "0:10", to: "mp3", ranges: JSON.stringify({ "a.mp3|1": { start: "0:02", end: "0:05" } }) },
    });
    expect(seen[0]).toMatchObject({ start: "0:02", end: "0:05", to: "mp3" });
    expect(seen[1].start).toBeUndefined();
    expect(seen[1].to).toBe("mp3");
  });

  it("remembers the part of each file when you switch between them", async () => {
    vi.stubGlobal(
      "AudioContext",
      class {
        decodeAudioData = async () => ({ duration: 20, numberOfChannels: 1, getChannelData: () => new Float32Array(100).fill(0.5) });
        close = async () => undefined;
      },
    );
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    const { useState } = await import("react");
    const files = [new File(["1"], "one.mp3"), new File(["22"], "two.mp3")];
    let current: Record<string, unknown> = {};
    function Harness() {
      const [v, setV] = useState<Record<string, string | number | boolean | undefined>>({ start: "", end: "" });
      current = v;
      return <AudioWaveAssist slug="audio-trimmer-cutter" files={files} values={v} onChange={setV} />;
    }
    render(<Harness />);
    await waitFor(() => expect(screen.getByTestId("wave-range").textContent).toContain("0:20"));
    fireEvent.keyDown(screen.getByTestId("wave-handle-start"), { key: "ArrowRight", shiftKey: true });
    await waitFor(() => expect(current.start).toBe("0:01"));
    fireEvent.click(screen.getByRole("button", { name: "two.mp3" }));
    await waitFor(() => expect(current.start).toBe(""));
    await waitFor(() => expect(screen.getByTestId("wave-range").textContent).toContain("0:00"));
    fireEvent.click(screen.getByRole("button", { name: "one.mp3" }));
    await waitFor(() => expect(current.start).toBe("0:01"));
    vi.unstubAllGlobals();
  });
});
