import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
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
// The feed's map and actions are out of scope here: the map needs WebGL and the
// actions need a Supabase server client.
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/lib/actions/activities", () => ({
  joinActivity: vi.fn(),
  leaveActivity: vi.fn(),
}));
vi.mock("@/lib/actions/profiles", () => ({ updateUserLocation: vi.fn() }));

import PrivacyPage, { generateMetadata as privacyMetadata } from "@/app/(app)/privacy/page";
import TermsPage, { generateMetadata as termsMetadata } from "@/app/(app)/terms/page";
import ActivityFeed from "@/components/activities/activity-feed";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  WAIVER_RETENTION_PERIOD,
  fillLegalPlaceholders,
} from "@/lib/legal";

async function renderPage(Page: () => Promise<React.ReactElement>) {
  return render(await Page());
}

describe("fillLegalPlaceholders", () => {
  it("replaces every placeholder, the email as a mailto link", () => {
    const out = fillLegalPlaceholders(
      "{{EFFECTIVE_DATE}} {{CONTACT_EMAIL}} {{RETENTION_PERIOD}} {{CONTACT_EMAIL}}",
    );
    expect(out).not.toContain("{{");
    expect(out).toBe(
      `${LEGAL_EFFECTIVE_DATE} [${LEGAL_CONTACT_EMAIL}](mailto:${LEGAL_CONTACT_EMAIL}) ${WAIVER_RETENTION_PERIOD} [${LEGAL_CONTACT_EMAIL}](mailto:${LEGAL_CONTACT_EMAIL})`,
    );
  });
});

describe.each([
  ["privacy", PrivacyPage, privacyMetadata, "Privacy policy", "Privacy policy · Rally"],
  ["terms", TermsPage, termsMetadata, "Terms of service", "Terms of service · Rally"],
])("/%s", (_, Page, metadata, heading, title) => {
  it("renders the document heading", async () => {
    await renderPage(Page);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
  });

  it("replaces every placeholder", async () => {
    const { container } = await renderPage(Page);
    expect(container.textContent).not.toContain("{{");
    expect(container.textContent).toContain(`Effective ${LEGAL_EFFECTIVE_DATE}`);
  });

  it("renders the contact email as a mailto link", async () => {
    await renderPage(Page);
    const links = screen.getAllByRole("link", { name: LEGAL_CONTACT_EMAIL });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute("href", `mailto:${LEGAL_CONTACT_EMAIL}`);
    }
  });

  it("uses an absolute title so the root template does not double it", async () => {
    expect((await metadata()).title).toEqual({ absolute: title });
  });

  it("shows the footer", async () => {
    await renderPage(Page);
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });
});

describe("interim legal values", () => {
  it("uses the launch effective date and the interim retention period", () => {
    expect(LEGAL_CONTACT_EMAIL).toBe("hello@rallytime.xyz");
    expect(LEGAL_EFFECTIVE_DATE).toBe("December 11, 2026");
    expect(WAIVER_RETENTION_PERIOD).toBe(
      "as long as reasonably needed to resolve potential legal claims",
    );
  });

  it("reads as a sentence in the privacy policy", async () => {
    const { container } = await renderPage(PrivacyPage);
    expect(container.textContent).toContain(
      "for as long as reasonably needed to resolve potential legal claims.",
    );
    expect(container.textContent).toContain("Effective December 11, 2026");
  });
});

describe("/privacy tables", () => {
  it("renders the markdown tables inside a horizontal scroll wrapper", async () => {
    await renderPage(PrivacyPage);
    const tables = screen.getAllByRole("table");
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      expect(table.parentElement).toHaveClass("overflow-x-auto");
    }
  });
});

function renderFeed(activities: React.ComponentProps<typeof ActivityFeed>["activities"] = []) {
  return render(
    <ActivityFeed
      activities={activities}
      userId={null}
      participantWaiverAccepted={false}
      userActivities={[]}
      profileLat={null}
      profileLng={null}
    />,
  );
}

describe("feed footer", () => {
  it("links to Privacy and Terms with the company line", () => {
    renderFeed();
    // The mobile list and the xl panel each carry one; check both.
    const footers = screen.getAllByRole("contentinfo");
    expect(footers).toHaveLength(2);
    for (const footer of footers) {
      const f = within(footer);
      expect(f.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
      expect(f.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
      expect(f.getByText("© Saguaro Crossing LLC")).toBeInTheDocument();
    }
  });

  it("sits in flow at the bottom of a min-h-full column inside each list scroll area", () => {
    renderFeed();
    for (const footer of screen.getAllByRole("contentinfo")) {
      expect(footer).toHaveClass("mt-auto");
      expect(footer).not.toHaveClass("fixed");
      expect(footer).not.toHaveClass("sticky");
      const column = footer.parentElement!;
      expect(column).toHaveClass("min-h-full", "flex", "flex-col");
      expect(column.parentElement).toHaveClass("overflow-y-auto");
    }
  });

  it("centers at every breakpoint", () => {
    renderFeed();
    const [mobile, desktop] = screen.getAllByRole("contentinfo");
    expect(mobile.closest(".xl\\:hidden")).not.toBeNull();
    expect(desktop.closest(".xl\\:flex")).not.toBeNull();
    for (const footer of [mobile, desktop]) {
      expect(footer).toHaveClass("justify-center", "text-xs", "py-3");
      expect(footer).not.toHaveClass("justify-start");
    }
  });
});
