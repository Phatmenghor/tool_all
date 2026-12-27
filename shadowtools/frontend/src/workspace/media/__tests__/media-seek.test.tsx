/** Regression coverage for the media stage seek control. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { useMediaT } from "../media-i18n";
import { MediaStage, NO_EFFECTS } from "../media-player";

vi.mock("../waveform-data", () => ({ useWaveform: () => ({ status: "loading" }) }));
vi.mock("../timeline-filmstrip", () => ({ useFilmstrip: () => [] }));

const source = { url: "blob:seek", name: "sample.mp3", kind: "audio", blob: new Blob() } as const;

function Stage({ disabled }: { disabled?: boolean }) {
  return <MediaStage t={useMediaT()} source={source} effects={NO_EFFECTS} original disabled={disabled} />;
}

it("shares seek state with the media time, the timeline and the transport", async () => {
  const user = userEvent.setup();
  const { container, rerender } = render(<Stage />);
  const slider = within(screen.getByTestId("transport")).getByRole("slider", { name: "Playback position" });
  expect(slider).toBeDisabled();
  expect(slider).toHaveAttribute("type", "range");

  const audio = container.querySelector("audio")!;
  Object.defineProperty(audio, "duration", { value: 20 });
  fireEvent.loadedMetadata(audio);
  expect(slider).toBeEnabled();
  screen.getByTestId("stage-mute").focus();
  await user.tab();
  await user.tab();
  expect(slider).toHaveFocus();

  // jsdom does not perform native slider key defaults; dispatch the value a user would select.
  fireEvent.change(slider, { target: { value: "5" } });
  expect(audio.currentTime).toBe(5);
  expect(slider).toHaveAttribute("aria-valuetext", "0:05 of 0:20");
  expect(screen.getByTestId("timeline-playhead")).toHaveStyle({ left: "25%" });

  audio.currentTime = 10;
  fireEvent.timeUpdate(audio);
  expect(slider).toHaveValue("10");
  expect(screen.getByTestId("stage-time")).toHaveTextContent("0:10");
  expect(screen.getByTestId("timeline-playhead")).toHaveStyle({ left: "50%" });

  rerender(<Stage disabled />);
  expect(slider).toBeDisabled();
});

it("names the seek control and announces the position in Khmer", () => {
  const { container } = render(
    <I18nPreviewScope locale="kh">
      <Stage />
    </I18nPreviewScope>,
  );
  const audio = container.querySelector("audio")!;
  Object.defineProperty(audio, "duration", { value: 20 });
  fireEvent.loadedMetadata(audio);
  expect(screen.getByRole("slider", { name: "ទីតាំងចាក់មេឌៀ" })).toHaveAttribute("aria-valuetext", "0:00 ក្នុងចំណោម 0:20");
});
