import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EditProfileForm from "@/components/profile/edit-profile-form";

const { pushMock, refreshMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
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
    expect(screen.getByText("(optional)")).toBeInTheDocument();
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
