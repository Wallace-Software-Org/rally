import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ProfileSettingsMenu from "@/components/profile/profile-settings-menu";

const { push, refresh, signOut } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));
vi.mock("@/lib/actions/profiles", () => ({ signOut }));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const gear = () => screen.getByRole("button", { name: "Profile settings" });
const menu = () => screen.queryByRole("menu", { name: "Profile settings" });
const item = (name: string) => screen.getByRole("menuitem", { name });

function openMenu() {
  render(<ProfileSettingsMenu />);
  fireEvent.click(gear());
}

beforeEach(() => {
  vi.clearAllMocks();
  signOut.mockResolvedValue({ error: null });
});

describe("ProfileSettingsMenu", () => {
  it("starts closed, then opens on the gear", () => {
    render(<ProfileSettingsMenu />);
    expect(gear()).toHaveAttribute("aria-haspopup", "menu");
    expect(gear()).toHaveAttribute("aria-expanded", "false");
    expect(menu()).toBeNull();

    fireEvent.click(gear());
    expect(gear()).toHaveAttribute("aria-expanded", "true");
    expect(menu()).toBeInTheDocument();
  });

  it("lists Edit profile then Sign out, Sign out in the danger color", () => {
    openMenu();
    const items = screen.getAllByRole("menuitem");
    expect(items.map((el) => el.textContent)).toEqual(["Edit profile", "Sign out"]);
    expect(item("Sign out")).toHaveClass("text-brand-danger");
    expect(item("Edit profile")).not.toHaveClass("text-brand-danger");
  });

  it("Edit profile links to the edit page and closes the menu", () => {
    openMenu();
    expect(item("Edit profile")).toHaveAttribute("href", "/profile/edit");
    fireEvent.click(item("Edit profile"));
    expect(menu()).toBeNull();
  });

  it("Sign out calls the sign-out action and lands on the feed", async () => {
    openMenu();
    fireEvent.click(item("Sign out"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalled();
  });

  it("stays put and re-enables Sign out when sign out fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    signOut.mockResolvedValueOnce({ error: "network" });
    openMenu();
    fireEvent.click(item("Sign out"));

    await waitFor(() => expect(item("Sign out")).not.toBeDisabled());
    expect(push).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("Escape closes the menu and returns focus to the gear", () => {
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menu()).toBeNull();
    expect(gear()).toHaveFocus();
  });

  it("closes on an outside click", () => {
    openMenu();
    fireEvent.mouseDown(document.body);
    expect(menu()).toBeNull();
  });

  it("is keyboard navigable: focus starts on the first item, arrows wrap", () => {
    openMenu();
    expect(item("Edit profile")).toHaveFocus();

    fireEvent.keyDown(menu()!, { key: "ArrowDown" });
    expect(item("Sign out")).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: "ArrowDown" });
    expect(item("Edit profile")).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: "ArrowUp" });
    expect(item("Sign out")).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: "Home" });
    expect(item("Edit profile")).toHaveFocus();
    fireEvent.keyDown(menu()!, { key: "End" });
    expect(item("Sign out")).toHaveFocus();
  });

  it("right-aligns the panel under the gear", () => {
    // FilterPanel anchors by right offset; with align="end" it does so even
    // when the gear sits left of the viewport midpoint (the xl sidebar).
    render(<ProfileSettingsMenu />);
    vi.spyOn(gear(), "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 140,
      bottom: 60,
    } as DOMRect);
    fireEvent.click(gear());
    const panel = menu()!.parentElement!;
    expect(panel.style.right).not.toBe("");
    expect(panel.style.left).toBe("");
  });
});
