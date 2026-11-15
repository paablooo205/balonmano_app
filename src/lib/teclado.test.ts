import { describe, expect, it } from "vitest";
import { esObjetivoEditable } from "./teclado";

const objetivo = (o: object) => o as unknown as EventTarget;

describe("esObjetivoEditable", () => {
  it("campos de texto, áreas, selects y contentEditable: sí", () => {
    expect(esObjetivoEditable(objetivo({ tagName: "INPUT" }))).toBe(true);
    expect(esObjetivoEditable(objetivo({ tagName: "TEXTAREA" }))).toBe(true);
    expect(esObjetivoEditable(objetivo({ tagName: "SELECT" }))).toBe(true);
    expect(esObjetivoEditable(objetivo({ tagName: "DIV", isContentEditable: true }))).toBe(true);
  });

  it("body, botones o sin objetivo: no", () => {
    expect(esObjetivoEditable(objetivo({ tagName: "BODY", isContentEditable: false }))).toBe(false);
    expect(esObjetivoEditable(objetivo({ tagName: "BUTTON" }))).toBe(false);
    expect(esObjetivoEditable(null)).toBe(false);
  });
});
