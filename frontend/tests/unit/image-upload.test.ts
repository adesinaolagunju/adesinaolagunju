import { describe, expect, it } from "vitest";
import { altFromFileName, textFromFileName } from "@/lib/image-upload";

describe("text from a file name", () => {
  it.each([
    ["team-launch_day 2024.jpg", "Team launch day 2024"],
    ["Lagos_Tech_Summit.PNG", "Lagos Tech Summit"],
    ["speakingAtConference.webp", "Speaking At Conference"],
    ["IMG_20240101_123456.jpg", ""],
    ["WhatsApp Image 2024-05-01 at 10.15.22.jpeg", ""],
    ["IMG_4421 graduation.jpg", "Graduation"],
    ["2023 award night.jpg", "2023 award night"],
    ["team-photo.png", "Team photo"],
    ["Screenshot 2024-03-02 photo.png", ""],
  ])("%s", (name, expected) => expect(textFromFileName(name)).toBe(expected));

  it("falls back when the name says nothing", () => {
    expect(altFromFileName("DSC_0042.JPG")).toBe("Photo");
    expect(altFromFileName("portfolio-cover.jpg")).toBe("Portfolio cover");
  });
});
