import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SpecialInstructionsSection } from "./SpecialInstructionsSection";

describe("SpecialInstructionsSection", () => {
  it.each(["", "   ", "nil", "Nil", "NIL", "  1. nil  ", "1. NIL\r\n2. nil", "1. "])(
    "hides the entire section for placeholder %j",
    (text) => expect(renderToStaticMarkup(<SpecialInstructionsSection text={text} />)).toBe(""),
  );

  it("preserves real instructions", () => {
    const html = renderToStaticMarkup(<SpecialInstructionsSection text="1. Wheelchair assistance required" />);
    expect(html).toContain("Special Instructions");
    expect(html).toContain("1. Wheelchair assistance required");
  });

  it("removes nil-only lines without dropping genuine text", () => {
    const html = renderToStaticMarkup(<SpecialInstructionsSection text={"1. nil\r\n2. Wheelchair assistance required\n3. Nil charges for children"} />);
    expect(html).not.toContain("1. nil");
    expect(html).toContain("2. Wheelchair assistance required");
    expect(html).toContain("3. Nil charges for children");
  });
});
