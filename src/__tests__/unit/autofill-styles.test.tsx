import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { render, screen } from "@testing-library/react";
import ProfileLinkField from "@/components/profile/profile-link-field";
import EditProfileForm from "@/components/profile/edit-profile-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/actions/profiles", () => ({
  signOut: vi.fn(),
  checkUsername: vi.fn(async () => ({ available: true })),
  uploadAvatar: vi.fn(),
  updateProfile: vi.fn(),
}));

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

describe("autofill override", () => {
  it("covers field-base and autofill-brand inputs, with an opt-in focus ring", () => {
    for (const sel of [
      ".field-base:-webkit-autofill",
      ".field-base:-webkit-autofill:focus",
      ".autofill-brand:-webkit-autofill",
      ".autofill-brand:-webkit-autofill:focus",
      ".autofill-ring:-webkit-autofill:focus",
    ]) {
      expect(css).toContain(sel);
    }
    expect(css).toContain("box-shadow: inset 0 0 0 1000px var(--color-brand-input)");
    expect(css).toContain("-webkit-text-fill-color: var(--color-brand-text)");
  });

  it("applies to the Profile link inner input, without its own ring", () => {
    render(
      <ProfileLinkField
        value="jane"
        onChange={vi.fn()}
        status="idle"
        hint={null}
        prefix="rallytime.xyz/profile/"
      />,
    );
    const input = screen.getByLabelText("Profile link");
    expect(input).toHaveClass("autofill-brand");
    // The wrapper draws the focus ring, so the input must not add another.
    expect(input).not.toHaveClass("autofill-ring");
  });

  it("applies to the Edit profile Instagram input, keeping its focus ring", () => {
    render(
      <EditProfileForm
        profile={{
          username: "jane",
          full_name: "Jane",
          avatar_url: null,
          city: null,
          bio: null,
          instagram_handle: null,
          sports: [],
          notification_emails: true,
        }}
        profileUrlPrefix="rallytime.xyz/profile/"
      />,
    );
    const ig = screen.getByPlaceholderText("yourhandle");
    expect(ig).toHaveClass("autofill-brand", "autofill-ring");
  });
});
