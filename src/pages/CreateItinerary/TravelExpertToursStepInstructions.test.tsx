// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TravelExpertToursStepInstructions } from "./TravelExpertToursStepInstructions";

afterEach(cleanup);

function Editor({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <TravelExpertToursStepInstructions value={value} onChange={setValue} />;
}

const field = () => screen.getByRole("textbox", { name: /special instructions/i }) as HTMLTextAreaElement;

describe("optional tours special instructions", () => {
  it("starts blank without emitting a default, even after rerender", () => {
    const onChange = vi.fn();
    const { rerender } = render(<TravelExpertToursStepInstructions value="" onChange={onChange} />);
    expect(field().value).toBe("");
    rerender(<TravelExpertToursStepInstructions value="" onChange={onChange} />);
    expect(onChange).not.toHaveBeenCalled();
  });
  it("does not generate a numbered empty instruction when Enter is pressed", () => {
    const onChange = vi.fn();
    render(<TravelExpertToursStepInstructions value="" onChange={onChange} />);
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });
  it("numbers real input and allows it to be cleared", () => {
    render(<Editor />);
    fireEvent.change(field(), { target: { value: "Wheelchair assistance" } });
    expect(field().value).toBe("1. Wheelchair assistance");
    fireEvent.change(field(), { target: { value: "" } });
    expect(field().value).toBe("");
  });
  it("preserves saved real instructions", () => {
    render(<Editor initial="1. Vegetarian meals" />);
    expect(field().value).toBe("1. Vegetarian meals");
  });
});
