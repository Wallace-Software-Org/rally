import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ProfileView from "@/components/profile/profile-view";
import type { ProfilePage } from "@/types";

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

// The tab managers are exercised elsewhere; stub them down to a marker so these
// tests can tell which list the body is showing without their internals.
vi.mock("@/components/profile/hosting-manager", () => ({
  default: () => <div>hosting-list</div>,
}));
vi.mock("@/components/profile/attending-manager", () => ({
  default: () => <div>attending-list</div>,
}));

function makeProfile(over: Partial<ProfilePage> = {}): ProfilePage {
  return {
    id: "u1",
    username: "wallace",
    full_name: "Wallace Palmer",
    avatar_url: null,
    city: "Scottsdale",
    bio: "Runner",
    instagram_handle: "wallaceig",
    sports: ["running"],
    hosted_count: 0,
    attended_count: 0,
    going: [],
    hosting: [],
    ...over,
  };
}

const links = (name: string) => screen.queryAllByRole("link", { name });

describe("ProfileView header action row", () => {
  it("does not render the raw instagram handle as a pill", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(screen.queryByText("wallaceig")).not.toBeInTheDocument();
  });

  it("owner with instagram shows both, sharing the row", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(links("Instagram").length).toBeGreaterThan(0);
    expect(links("Edit profile").length).toBeGreaterThan(0);
    // Instagram button links to the handle, labeled "Instagram".
    expect(links("Instagram")[0]).toHaveAttribute(
      "href",
      "https://instagram.com/wallaceig",
    );
    // Side by side below xl, stacked full width at xl.
    expect(links("Instagram")[0]).toHaveClass("flex-1", "xl:w-full");
    expect(links("Edit profile")[0]).toHaveClass("flex-1", "xl:w-full");
  });

  it("visitor with instagram shows Instagram only, unstretched", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="other" />);
    expect(links("Instagram").length).toBeGreaterThan(0);
    expect(links("Edit profile").length).toBe(0);
    // Alone in the row it keeps its own width instead of filling the card.
    expect(links("Instagram")[0]).toHaveClass("flex-none", "xl:w-full");
    expect(links("Instagram")[0].className).not.toContain("flex-1");
  });

  it("owner without instagram shows Edit profile only", () => {
    render(
      <ProfileView
        profile={makeProfile({ instagram_handle: null })}
        currentUserId="u1"
      />,
    );
    expect(links("Instagram").length).toBe(0);
    expect(links("Edit profile").length).toBeGreaterThan(0);
    expect(links("Edit profile")[0]).toHaveClass("flex-1", "xl:w-full");
  });

  it("visitor without instagram shows no action buttons", () => {
    render(
      <ProfileView
        profile={makeProfile({ instagram_handle: null })}
        currentUserId="other"
      />,
    );
    expect(links("Instagram").length).toBe(0);
    expect(links("Edit profile").length).toBe(0);
  });

  it("drops View feed for everyone", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(links("View feed").length).toBe(0);
  });
});

// Both layout trees mount at once, so the city line appears twice when it
// appears at all. These count matches rather than asserting on a single node.
describe("ProfileView identity header", () => {
  const stats = () => screen.queryAllByText("0 attended · 0 hosted");
  const cityLine = () => screen.queryAllByText("Scottsdale")[0].closest("p");
  const nameLine = () =>
    screen.queryAllByText("Wallace Palmer")[0].closest("p");

  it("renders the city under the name when one is set", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(screen.queryAllByText("Scottsdale").length).toBeGreaterThan(0);
  });

  it("renders nothing for city when it is null", () => {
    render(
      <ProfileView profile={makeProfile({ city: null })} currentUserId="u1" />,
    );
    expect(screen.queryByText("Scottsdale")).not.toBeInTheDocument();
    // The name and the stats line are still there, with nothing between them.
    expect(screen.queryAllByText("Wallace Palmer").length).toBeGreaterThan(0);
    expect(stats().length).toBeGreaterThan(0);
  });

  // One even gap down the stack, so a missing city changes the line count and
  // nothing else. The old conditional 2.5/0.5 split is gone.
  it("spaces every line in the stack evenly", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(cityLine()).toHaveClass("mt-1");
    expect(stats()[0]).toHaveClass("mt-1");
    for (const el of [cityLine(), stats()[0]]) {
      expect(el).not.toHaveClass("mt-2.5");
      expect(el).not.toHaveClass("mt-0.5");
    }
  });

  it("keeps the same gap above the stats line when there is no city", () => {
    render(
      <ProfileView profile={makeProfile({ city: null })} currentUserId="u1" />,
    );
    expect(stats()[0]).toHaveClass("mt-1");
    expect(stats()[0]).not.toHaveClass("mt-2.5");
    expect(stats()[0]).not.toHaveClass("mt-0.5");
  });

  it("is a visitor-visible line too, not owner only", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="other" />);
    expect(screen.queryAllByText("Scottsdale").length).toBeGreaterThan(0);
  });

  it("drops the @username line for every viewer", () => {
    for (const viewer of ["u1", "other", null]) {
      const { unmount } = render(
        <ProfileView profile={makeProfile()} currentUserId={viewer} />,
      );
      expect(screen.queryByText("@wallace")).not.toBeInTheDocument();
      unmount();
    }
  });

  // The three lines step down in size, so the hierarchy reads name, then city,
  // then counts. City sits between the two, never at either end.
  it("sizes the city below the name and above the stats line", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(nameLine()).toHaveClass("text-lg");
    expect(cityLine()).toHaveClass("text-[15px]");
    expect(stats()[0]).toHaveClass("text-[13px]");
  });

  // City is the warm token, the counts stay muted, so the two lines below the
  // name are told apart by color as well as size.
  it("colors the city warm and leaves the stats muted", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(cityLine()).toHaveClass("text-brand-warm");
    expect(cityLine()).not.toHaveClass("text-brand-muted");
    expect(stats()[0]).toHaveClass("text-brand-muted");
  });

  // The pin takes its color from the line, so it warms with the text instead of
  // carrying a color of its own.
  it("lets the pin inherit the city line's color", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    const pin = cityLine()?.querySelector("svg");
    expect(pin).toBeTruthy();
    expect(pin).toHaveAttribute("fill", "currentColor");
    // className on an SVG element is an SVGAnimatedString, so read the attribute.
    expect(pin?.getAttribute("class") ?? "").not.toContain("text-");
  });

  // At xl the name is centered on its own and the icon hangs off its right
  // edge, out of the flow, so it cannot pull the name off center.
  it("centers the desktop name with the copy icon outside the centering", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);

    const row = nameLine()?.parentElement;
    expect(row).toHaveClass("relative");

    const icon = screen.queryAllByRole("button", { name: "Copy feed link" })[0];
    expect(row).toContainElement(icon);
    expect(icon).toHaveClass("xl:absolute", "xl:left-full", "xl:ml-1");
    // Vertically centered against the name rather than top-aligned.
    expect(icon).toHaveClass("xl:top-1/2", "xl:-translate-y-1/2");
    // The centering itself is the column's, and the row is not stretched.
    expect(row?.parentElement).toHaveClass("xl:items-center");
  });
});

describe("ProfileView share feed", () => {
  const shareButtons = () =>
    screen.queryAllByRole("button", { name: "Copy feed link" });

  it("owner sees the share icon by the display name", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(shareButtons().length).toBeGreaterThan(0);
    // It sits in the same row as the name, now that @username is gone.
    expect(shareButtons()[0].parentElement).toHaveTextContent("Wallace Palmer");
    // The old full-width labelled button is gone.
    expect(screen.queryByText("Share feed")).not.toBeInTheDocument();
  });

  it("visitor sees it too", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="other" />);
    expect(shareButtons().length).toBeGreaterThan(0);
  });

  it("copies the feed url and flips to a copied state", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<ProfileView profile={makeProfile()} currentUserId="other" />);
    fireEvent.click(shareButtons()[0]);

    await waitFor(() =>
      expect(
        screen.queryAllByRole("button", { name: "Feed link copied" }).length,
      ).toBeGreaterThan(0),
    );
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("/feed/wallace"),
    );
  });
});

// Both layout trees mount at once (mobile and desktop), so these count matches
// rather than asserting on a single node.
const tabs = (name: RegExp) => screen.queryAllByRole("button", { name });

describe("ProfileView tabs", () => {
  it("owner sees both tabs, starting on Hosting", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(tabs(/Hosting/).length).toBeGreaterThan(0);
    expect(tabs(/Attending/).length).toBeGreaterThan(0);
    expect(screen.queryAllByText("hosting-list").length).toBeGreaterThan(0);
    expect(screen.queryByText("attending-list")).not.toBeInTheDocument();
  });

  it("visitor sees no tab bar at all", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="other" />);
    expect(tabs(/Hosting/).length).toBe(0);
    expect(tabs(/Attending/).length).toBe(0);
  });

  it("visitor gets the hosting list as the profile body, never attending", () => {
    render(
      <ProfileView
        profile={makeProfile({ going: [] })}
        currentUserId="other"
      />,
    );
    expect(screen.queryAllByText("hosting-list").length).toBeGreaterThan(0);
    expect(screen.queryByText("attending-list")).not.toBeInTheDocument();
  });

  it("signed-out visitor is treated as a visitor", () => {
    render(<ProfileView profile={makeProfile()} currentUserId={null} />);
    expect(tabs(/Attending/).length).toBe(0);
    expect(screen.queryAllByText("hosting-list").length).toBeGreaterThan(0);
  });
});

describe("ProfileView legal footer", () => {
  it("renders no site footer (feed, waiver, and legal pages only)", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });
});
