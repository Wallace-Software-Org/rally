import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EditProfileForm from "@/components/profile/edit-profile-form";
import { updateProfile } from "@/lib/actions/profiles";

const { pushMock, replaceMock, refreshMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: refreshMock }),
}));

vi.mock("@/lib/actions/profiles", () => ({
  signOut: vi.fn(async () => ({ error: null })),
  checkUsername: vi.fn(async () => ({ available: true })),
  uploadAvatar: vi.fn(),
  updateProfile: vi.fn(),
}));

const baseProfile = {
  username: "wallace",
  full_name: "Wallace Palmer",
  avatar_url: null,
  city: null,
  bio: null,
  instagram_handle: null,
  sports: [],
  notification_emails: true,
};

const PREFIX = "rallytime.xyz/profile/";

describe("EditProfileForm city and profile link", () => {
  it("offers City as an optional field with its helper line", () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);

    expect(screen.getByLabelText(/City/)).toHaveValue("");
    expect(screen.getByText(/^City/).closest("label")).toHaveTextContent(
      "City (optional)",
    );
    expect(screen.getByText("Shown on your profile")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Where you're based"),
    ).toBeInTheDocument();
  });

  it("seeds City from the saved value", () => {
    render(
      <EditProfileForm
        profile={{ ...baseProfile, city: "Phoenix" }}
        profileUrlPrefix={PREFIX}
      />,
    );
    expect(screen.getByLabelText(/City/)).toHaveValue("Phoenix");
  });

  it("labels the username field Profile link and shows the real URL prefix", () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);

    expect(screen.getByLabelText("Profile link")).toHaveValue("wallace");
    expect(screen.getByText(PREFIX)).toBeInTheDocument();
    expect(
      screen.getByText("Your shareable profile address"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Username")).not.toBeInTheDocument();
  });

  it("still reports availability while editing the username", async () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);

    // Their own username reports nothing: the check icon already says it is
    // theirs, so the hint would be noise.
    expect(screen.queryByText("Available.")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Profile link"), {
      target: { value: "wa" },
    });
    expect(
      screen.getByText("At least 3 characters required."),
    ).toBeInTheDocument();
  });
});

describe("EditProfileForm sign out", () => {
  beforeEach(() => {
    pushMock.mockClear();
    refreshMock.mockClear();
  });

  it("redirects to the feed (not the sign-in page) after signing out", async () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);

    // First click arms the confirm state, second click signs out.
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm sign out?" }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/"));
    expect(refreshMock).toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalledWith("/login");
  });
});

describe("EditProfileForm Your activities", () => {
  function renderWith(sports: string[]) {
    return render(
      <EditProfileForm
        profile={{ ...baseProfile, sports }}
        profileUrlPrefix={PREFIX}
      />,
    );
  }

  it("shows the heading and helper above an always-visible grid", () => {
    renderWith([]);
    const heading = screen.getByRole("heading", { name: "Your activities" });
    expect(heading).toHaveClass("text-base", "font-medium", "text-brand-text");
    expect(
      screen.getByText("Pick what you're up for. These show first in your feed."),
    ).toHaveClass("text-xs", "text-brand-muted");
    // No click needed: every chip is already rendered.
    const group = screen.getByRole("group", { name: "Your activities" });
    expect(group.querySelectorAll("button[aria-pressed]")).toHaveLength(9);
  });

  it("has no collapsible toggle and no summary tags", () => {
    const { container } = renderWith(["running", "hiking"]);
    expect(container.querySelector("[aria-expanded]")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Activities/ })).toBeNull();
    // Summary tags were ActivityPills (tag-teal spans); only chips remain.
    expect(container.querySelector("span.tag-teal")).toBeNull();
  });

  // The form receives canonical keys (getProfileById reads profiles.sports
  // through profileSportKeys); older display-name rows are covered there.
  it("marks saved activities selected", () => {
    renderWith(["running", "hiking"]);
    expect(screen.getByRole("button", { name: "Running" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Hiking" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Golf" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps the solid teal selected and outline unselected chip states", () => {
    renderWith(["running"]);
    expect(screen.getByRole("button", { name: "Running" })).toHaveClass(
      "bg-brand-teal",
      "text-white",
    );
    expect(screen.getByRole("button", { name: "Golf" })).toHaveClass(
      "border-brand-border",
      "text-brand-muted",
    );
  });

  it("sits after City and before Profile link", () => {
    renderWith([]);
    const city = screen.getByLabelText(/City/);
    const heading = screen.getByRole("heading", { name: "Your activities" });
    const profileLink = screen.getByLabelText("Profile link");
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(city.compareDocumentPosition(heading) & follows).toBeTruthy();
    expect(heading.compareDocumentPosition(profileLink) & follows).toBeTruthy();
  });
});

describe("EditProfileForm Instagram copy", () => {
  it("matches onboarding: label with (optional) and the shared helper", () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    const label = screen.getByText(/^Instagram handle/).closest("label")!;
    expect(label).toHaveTextContent("Instagram handle (optional)");
    expect(
      screen.getByText("So people can find you after activities."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Used for your profile link and share cards"),
    ).toBeNull();
    // The fixed "@" prefix plus this placeholder reads "@yourhandle".
    expect(screen.getByPlaceholderText("yourhandle")).toBeInTheDocument();
  });
});

describe("EditProfileForm save", () => {
  beforeEach(() => {
    replaceMock.mockClear();
    pushMock.mockClear();
    vi.mocked(updateProfile).mockReset();
  });

  it("replaces history with the profile and the updated flag on success", async () => {
    vi.mocked(updateProfile).mockResolvedValue({ error: null } as never);
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(replaceMock).toHaveBeenCalledWith("/profile/wallace?updated=1"),
    );
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("stays on the form with no redirect when the save fails", async () => {
    vi.mocked(updateProfile).mockResolvedValue({ error: "Nope" } as never);
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Nope")).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
