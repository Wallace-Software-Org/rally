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
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/actions/profiles", () => ({ signOut: vi.fn() }));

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
  const complete = (over: Partial<ProfilePage> = {}) =>
    makeProfile({ avatar_url: "https://example.com/a.png", ...over });

  it("does not render the raw instagram handle as a pill", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(screen.queryByText("wallaceig")).not.toBeInTheDocument();
  });

  it.each([
    ["owner", "u1"],
    ["visitor", "other"],
    ["signed-out visitor", null],
  ])("has no Edit profile button in the header for the %s", (_, viewer) => {
    render(<ProfileView profile={complete()} currentUserId={viewer} />);
    expect(links("Edit profile")).toHaveLength(0);
    expect(screen.queryAllByRole("button", { name: "Edit profile" })).toHaveLength(0);
  });

  it.each([
    ["owner", "u1"],
    ["visitor", "other"],
  ])("gives Instagram the full row for the %s", (_, viewer) => {
    render(<ProfileView profile={complete()} currentUserId={viewer} />);
    const ig = links("Instagram");
    expect(ig.length).toBeGreaterThan(0);
    expect(ig[0]).toHaveAttribute("href", "https://instagram.com/wallaceig");
    for (const el of ig) {
      expect(el).toHaveClass("w-full");
      expect(el).not.toHaveClass("flex-none");
      expect(el).not.toHaveClass("flex-1");
    }
  });

  it("renders no action row without instagram", () => {
    render(
      <ProfileView
        profile={complete({ instagram_handle: null })}
        currentUserId="u1"
      />,
    );
    expect(links("Instagram")).toHaveLength(0);
  });

  it.each<[string, Partial<ProfilePage>]>([
    ["photo", { avatar_url: null }],
    ["activities", { sports: [] }],
  ])(
    "shows the nudge and the gear together (missing %s)",
    (_, over) => {
      render(<ProfileView profile={complete(over)} currentUserId="u1" />);
      expect(screen.queryAllByText("Finish your profile").length).toBeGreaterThan(0);
      expect(
        screen.queryAllByRole("button", { name: "Profile settings" }).length,
      ).toBeGreaterThan(0);
    },
  );

  it("drops View feed for everyone", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(links("View feed").length).toBe(0);
  });
});

describe("ProfileView settings gear", () => {
  const gears = () =>
    screen.queryAllByRole("button", { name: "Profile settings" });

  it("shows the gear to the owner in both layout trees", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(gears()).toHaveLength(2);
  });

  it.each([
    ["visitor", "other"],
    ["signed-out visitor", null],
  ])("never shows the gear to a %s", (_, viewer) => {
    render(<ProfileView profile={makeProfile()} currentUserId={viewer} />);
    expect(gears()).toHaveLength(0);
    expect(screen.queryByTestId("profile-settings")).toBeNull();
  });

  it("sits in the top right corner, out of the flow", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    for (const corner of screen.getAllByTestId("profile-settings")) {
      expect(corner).toHaveClass("absolute", "right-0", "xl:-top-2", "xl:-right-2");
      // Anchored to the avatar row, top edge level with the centered 60px
      // avatar on mobile.
      expect(corner).toHaveClass("top-[calc(50%-30px)]");
      expect(corner.parentElement).toHaveClass("relative", "items-center");
      expect(corner.parentElement).toContainElement(
        corner.parentElement!.querySelector(".w-15"),
      );
    }
  });

  it("draws a 32px box with the standard brand border and no fill", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    const gear = gears()[0];
    expect(gear).toHaveClass("w-8", "h-8", "border", "border-brand-border", "bg-transparent", "text-brand-warm");
    expect(gear).not.toHaveClass("w-10");
    expect(gear).not.toHaveClass("border-[1.5px]");
    expect(gear).not.toHaveClass("border-brand-warm");
    // Hover: icon to text color, border darkens slightly, never a fill.
    expect(gear).toHaveClass("hover:text-brand-text", "hover:border-brand-border-hover");
    expect(gear.className).not.toMatch(/hover:bg-/);
  });

  it("keeps a 40px tap target with an invisible hit area around the 32px box", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    // after:-inset-1 extends 4px each side: 32 + 8 = 40px, outside the layout.
    expect(gears()[0]).toHaveClass("relative", "after:absolute", "after:-inset-1");
  });

  it("reserves right padding on mobile so the name never runs under it", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    for (const col of screen.getAllByTestId("profile-name-column")) {
      expect(col).toHaveClass("pr-12", "xl:pr-0");
    }
  });

  it("reserves no padding for visitors", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="other" />);
    for (const col of screen.getAllByTestId("profile-name-column")) {
      expect(col).not.toHaveClass("pr-12");
    }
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

describe("ProfileView finish-your-profile nudge", () => {
  const AVATAR = "https://example.com/a.png";
  // The card renders in both the mobile and xl trees.
  const cards = () => screen.queryAllByText("Finish your profile");

  it("asks for a photo only when the photo is missing", () => {
    render(
      <ProfileView profile={makeProfile({ avatar_url: null, sports: ["running"] })} currentUserId="u1" />,
    );
    expect(cards()).toHaveLength(2);
    expect(
      screen.getAllByText("Add a photo so people know who's showing up."),
    ).toHaveLength(2);
    expect(links("Add a photo")).toHaveLength(2);
    expect(links("Add a photo")[0]).toHaveAttribute("href", "/profile/edit");
  });

  it("asks for activities only when they are missing", () => {
    render(
      <ProfileView profile={makeProfile({ avatar_url: AVATAR, sports: [] })} currentUserId="u1" />,
    );
    expect(
      screen.getAllByText(
        "Pick the activities you're into so they show first in your feed.",
      ),
    ).toHaveLength(2);
    expect(links("Pick activities")).toHaveLength(2);
    expect(links("Add a photo")).toHaveLength(0);
  });

  it("asks for both when both are missing", () => {
    render(
      <ProfileView profile={makeProfile({ avatar_url: null, sports: [] })} currentUserId="u1" />,
    );
    expect(
      screen.getAllByText(
        "Add a photo and the activities you're into so people know who's showing up.",
      ),
    ).toHaveLength(2);
    expect(links("Complete your profile")).toHaveLength(2);
  });

  it("is hidden when both are set, Instagram or not", () => {
    render(
      <ProfileView
        profile={makeProfile({ avatar_url: AVATAR, sports: ["running"], instagram_handle: null })}
        currentUserId="u1"
      />,
    );
    expect(cards()).toHaveLength(0);
  });

  it("is never shown to visitors", () => {
    render(
      <ProfileView profile={makeProfile({ avatar_url: null, sports: [] })} currentUserId="someone-else" />,
    );
    expect(cards()).toHaveLength(0);
  });
});

describe("ProfileView activity pills", () => {
  it("renders one wrapping row with equal gaps, no scroll container", () => {
    render(
      <ProfileView
        profile={makeProfile({ sports: ["running", "hiking", "pickleball", "golf"] })}
        currentUserId="u1"
      />,
    );
    // The identity card renders once in the mobile tree and once in the xl
    // tree; each now holds a single wrapping row (no separate scroller).
    const rows = screen.getAllByTestId("profile-activity-pills");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toHaveClass("flex", "flex-wrap", "gap-2");
      expect(row).not.toHaveClass("overflow-x-auto");
      expect(row.querySelector(".overflow-x-auto")).toBeNull();
      expect(row.querySelector(".truncate")).toBeNull();
    }
    // One pill per card, not a scroller copy plus a wrap copy.
    expect(screen.getAllByText("Pickleball")).toHaveLength(2);
  });

  it("centers the row at xl only", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    for (const row of screen.getAllByTestId("profile-activity-pills")) {
      expect(row).toHaveClass("xl:justify-center");
      expect(row).not.toHaveClass("justify-center");
    }
  });

  it("renders no row when there are no activities", () => {
    render(<ProfileView profile={makeProfile({ sports: [] })} currentUserId="u1" />);
    expect(screen.queryByTestId("profile-activity-pills")).toBeNull();
  });
});

describe("ProfileView Profile updated banner", () => {
  const banners = () => screen.queryAllByText("Profile updated");

  it("shows for the owner when the page passes the updated flag", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" showUpdatedBanner />);
    // Mobile and xl trees both mount; one copy each.
    expect(banners()).toHaveLength(2);
    for (const b of banners()) {
      expect(b.closest("[role=status]")).toHaveClass("border-brand-teal", "bg-brand-teal/10");
    }
  });

  it("does not show without the flag", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" />);
    expect(banners()).toHaveLength(0);
  });

  it("does not show to a visitor even with the flag", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="someone-else" showUpdatedBanner />);
    expect(banners()).toHaveLength(0);
  });

  it("dismisses on click", () => {
    render(<ProfileView profile={makeProfile()} currentUserId="u1" showUpdatedBanner />);
    fireEvent.click(screen.getAllByRole("button", { name: "Dismiss" })[0]);
    expect(banners()).toHaveLength(0);
  });

  it("strips the updated param from the URL so a refresh does not repeat it", () => {
    window.history.replaceState(null, "", "/profile/wallace?updated=1&x=2");
    render(<ProfileView profile={makeProfile()} currentUserId="u1" showUpdatedBanner />);
    expect(window.location.pathname).toBe("/profile/wallace");
    expect(window.location.search).toBe("?x=2");
    window.history.replaceState(null, "", "/");
  });
});
