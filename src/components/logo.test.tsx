import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./logo";

describe("Logo", () => {
  it("renders the Forma brand mark and wordmark", () => {
    render(<Logo />);

    expect(screen.getByRole("link", { name: /forma/i })).toHaveAttribute("href", "/");
    expect(screen.getByText("F")).toBeInTheDocument();
    expect(screen.getByText("Forma")).toBeInTheDocument();
    expect(screen.getByText("Testy sprawności")).toBeInTheDocument();
  });
});
