import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import EditProfileForm, {
  AVATAR_UPLOAD_TIMEOUT_MS,
} from "@/components/profile/edit-profile-form";
import { updateProfile, uploadAvatar } from "@/lib/actions/profiles";
import { COPY_FEEDBACK_MS } from "@/lib/brand";

const { pushMock, replaceMock, refreshMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: refreshMock }),
}));

vi.mock("@/lib/actions/profiles", () => ({
  checkUsername: vi.fn(async () => ({ available: true })),
  uploadAvatar: vi.fn(),
  updateProfile: vi.fn(),
}));

// The canvas resize is browser-only; pass the file straight through.
vi.mock("@/lib/utils/image-resize", () => ({
  resizeImageForUpload: vi.fn(async (f: File) => f),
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
    expect(group.querySelectorAll("button[aria-pressed]")).toHaveLength(12);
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
      screen.getByText("Hosts use it to add you to the group chat."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Used for your profile link and share cards"),
    ).toBeNull();
    // The fixed "@" prefix plus this placeholder reads "@yourhandle".
    expect(screen.getByPlaceholderText("yourhandle")).toBeInTheDocument();
  });

  it("keeps its teal-bordered look and strips @ and spaces as before", () => {
    render(
      <EditProfileForm
        profile={{ ...baseProfile, instagram_handle: "@wallace" }}
        profileUrlPrefix={PREFIX}
      />,
    );
    const ig = screen.getByPlaceholderText("yourhandle");
    // A stored leading @ is dropped on load.
    expect(ig).toHaveValue("wallace");
    expect(ig).toHaveClass("border-brand-teal", "pl-7", "pr-4");
    expect(ig.parentElement).toHaveTextContent("@");
    fireEvent.change(ig, { target: { value: "@new handle" } });
    expect(ig).toHaveValue("newhandle");
  });
});

function editCity(value: string) {
  fireEvent.change(screen.getByLabelText(/City/), { target: { value } });
}

function saveButton() {
  return screen.getByRole("button", { name: "Save changes" });
}

describe("EditProfileForm sign out", () => {
  it("does not render Sign out; it lives only in the gear menu", () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
    expect(screen.queryByText(/sign out/i)).toBeNull();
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
    editCity("Phoenix");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
      expect(replaceMock).toHaveBeenCalledWith("/profile/wallace?updated=1"),
    );
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("stays on the form with no redirect when the save fails", async () => {
    vi.mocked(updateProfile).mockResolvedValue({ error: "Nope" } as never);
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    editCity("Phoenix");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Nope")).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});

describe("EditProfileForm Save enabled only when changed", () => {
  it("is disabled on load", () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    expect(saveButton()).toBeDisabled();
  });

  it("enables after editing a field and disables again after reverting", () => {
    render(
      <EditProfileForm
        profile={{ ...baseProfile, city: "Phoenix" }}
        profileUrlPrefix={PREFIX}
      />,
    );
    editCity("Tempe");
    expect(saveButton()).toBeEnabled();
    editCity("Phoenix");
    expect(saveButton()).toBeDisabled();
  });

  it("treats whitespace-only edits as no change", () => {
    render(
      <EditProfileForm
        profile={{ ...baseProfile, city: "Phoenix" }}
        profileUrlPrefix={PREFIX}
      />,
    );
    editCity("Phoenix  ");
    expect(saveButton()).toBeDisabled();
  });

  it("enables after toggling email notifications and disables after toggling back", () => {
    render(<EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />);
    const toggle = screen.getByRole("switch");
    fireEvent.click(toggle);
    expect(saveButton()).toBeEnabled();
    fireEvent.click(toggle);
    expect(saveButton()).toBeDisabled();
  });

  it("does not count a sports reorder as a change", () => {
    render(
      <EditProfileForm
        profile={{ ...baseProfile, sports: ["running", "hiking"] }}
        profileUrlPrefix={PREFIX}
      />,
    );
    // Deselect then reselect Running: same set, now ordered hiking, running.
    fireEvent.click(screen.getByRole("button", { name: "Running" }));
    expect(saveButton()).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Running" }));
    expect(saveButton()).toBeDisabled();
  });
});

describe("EditProfileForm avatar upload", () => {
  const NEW_URL =
    "https://x.supabase.co/storage/v1/object/public/avatars/u1/avatar-1700000000000.webp";

  beforeEach(() => {
    vi.mocked(uploadAvatar).mockReset();
  });

  function pickFile(container: HTMLElement) {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["x"], "me.webp", { type: "image/webp" });
    fireEvent.change(input, { target: { files: [file] } });
  }

  function previewSrc(container: HTMLElement) {
    return container.querySelector("button[aria-label='Change photo'] img")?.getAttribute("src") ?? "";
  }

  it("clears Uploading and shows the returned URL on success", async () => {
    let resolve!: (v: { url: string; error: null }) => void;
    vi.mocked(uploadAvatar).mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { container } = render(
      <EditProfileForm
        profile={{ ...baseProfile, avatar_url: "https://x.supabase.co/old.webp" }}
        profileUrlPrefix={PREFIX}
      />,
    );
    pickFile(container);
    expect(await screen.findByText("Uploading...")).toBeInTheDocument();
    await waitFor(() => expect(uploadAvatar).toHaveBeenCalled());
    resolve({ url: NEW_URL, error: null });
    await waitFor(() => expect(screen.queryByText("Uploading...")).toBeNull());
    expect(decodeURIComponent(previewSrc(container))).toContain(
      "avatar-1700000000000.webp",
    );
  });

  it("keeps one status slot mounted before, during, and after an upload", async () => {
    let resolve!: (v: { url: string; error: null }) => void;
    vi.mocked(uploadAvatar).mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const { container } = render(
      <EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />,
    );
    const before = screen.getByTestId("avatar-status");
    expect(before).toHaveAttribute("aria-live", "polite");
    expect(before).toHaveClass("min-h-5");
    expect(before).toBeEmptyDOMElement();

    pickFile(container);
    await waitFor(() =>
      expect(screen.getByTestId("avatar-status")).toHaveTextContent("Uploading..."),
    );
    // Same node throughout: the slot never unmounts, so nothing below moves.
    expect(screen.getByTestId("avatar-status")).toBe(before);

    await waitFor(() => expect(uploadAvatar).toHaveBeenCalled());
    resolve({ url: NEW_URL, error: null });
    // After success the slot moves on to the confirmation (it clears after
    // COPY_FEEDBACK_MS, covered below), still the same node.
    await waitFor(() =>
      expect(screen.getByTestId("avatar-status")).toHaveTextContent("Photo updated"),
    );
    expect(screen.getByTestId("avatar-status")).toBe(before);
  });

  it("leaves Save disabled after an upload alone and shows Photo updated, then clears", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(uploadAvatar).mockResolvedValue({ url: NEW_URL, error: null });
      const { container } = render(
        <EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />,
      );
      pickFile(container);
      await waitFor(() =>
        expect(screen.getByTestId("avatar-status")).toHaveTextContent("Photo updated"),
      );
      expect(saveButton()).toBeDisabled();
      await act(async () => {
        vi.advanceTimersByTime(COPY_FEEDBACK_MS);
      });
      expect(screen.getByTestId("avatar-status")).toBeEmptyDOMElement();
      expect(saveButton()).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears Uploading and shows the error when the action fails", async () => {
    vi.mocked(uploadAvatar).mockResolvedValue({ url: null, error: "Image must be under 2MB" });
    const { container } = render(
      <EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />,
    );
    pickFile(container);
    expect(await screen.findByText("Image must be under 2MB")).toBeInTheDocument();
    expect(screen.queryByText("Uploading...")).toBeNull();
  });

  it("clears Uploading when the action throws", async () => {
    vi.mocked(uploadAvatar).mockRejectedValue(new Error("network"));
    const { container } = render(
      <EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />,
    );
    pickFile(container);
    expect(
      await screen.findByText("Could not upload that image. Try another one."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Uploading...")).toBeNull();
  });

  it("clears Uploading when the action never settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.mocked(uploadAvatar).mockReturnValue(new Promise(() => {}));
      const { container } = render(
        <EditProfileForm profile={baseProfile} profileUrlPrefix={PREFIX} />,
      );
      pickFile(container);
      expect(await screen.findByText("Uploading...")).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(AVATAR_UPLOAD_TIMEOUT_MS + 10);
      expect(
        await screen.findByText(/Upload is taking too long/),
      ).toBeInTheDocument();
      expect(screen.queryByText("Uploading...")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
