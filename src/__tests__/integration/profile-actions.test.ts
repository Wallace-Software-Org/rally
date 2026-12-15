import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetUser, mockFrom, mockStorageFrom, revalidatePath } = vi.hoisted(
  () => ({
    mockGetUser: vi.fn(),
    mockFrom: vi.fn(),
    mockStorageFrom: vi.fn(),
    revalidatePath: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    storage: { from: mockStorageFrom },
  })),
}));
vi.mock("next/cache", () => ({ revalidatePath }));

import {
  uploadAvatar,
  updateProfile,
  updateUserLocation,
} from "@/lib/actions/profiles";

beforeEach(() => {
  vi.clearAllMocks();
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
});

const asFile = (type: string, size: number) =>
  ({ type, size, name: `avatar.${type.split("/")[1]}` }) as unknown as File;

describe("uploadAvatar validation", () => {
  it("rejects a disallowed MIME type", async () => {
    const res = await uploadAvatar(asFile("image/gif", 1000));
    expect(res.error).toBe("Use a JPEG, PNG, or WebP image");
    expect(res.url).toBeNull();
  });

  it("rejects a file over 2MB", async () => {
    const res = await uploadAvatar(asFile("image/png", 3 * 1024 * 1024));
    expect(res.error).toBe("Image must be under 2MB");
  });

  it("blocks unauthenticated callers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const res = await uploadAvatar(asFile("image/png", 1000));
    expect(res.error).toBe("Not authenticated");
  });
});

describe("uploadAvatar storage path", () => {
  function wireStorage() {
    const upload = vi.fn(async () => ({ error: null }));
    const getPublicUrl = vi.fn((path: string) => ({
      data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/avatars/${path}` },
    }));
    mockStorageFrom.mockReturnValue({ upload, getPublicUrl });
    const eq = vi.fn(async () => ({ error: null }));
    const update = vi.fn(() => ({ eq }));
    mockFrom.mockReturnValue({ update });
    return { upload, update };
  }

  it("writes each upload to a new timestamped path and saves that URL", async () => {
    const { upload, update } = wireStorage();
    const now = vi.spyOn(Date, "now");

    now.mockReturnValue(1000);
    const first = await uploadAvatar(asFile("image/webp", 1000));
    now.mockReturnValue(2000);
    const second = await uploadAvatar(asFile("image/webp", 1000));
    now.mockRestore();

    const paths = upload.mock.calls.map((c) => (c as unknown[])[0]);
    expect(paths).toEqual(["u1/avatar-1000.webp", "u1/avatar-2000.webp"]);
    // No upsert: a new object each time, so the public URL changes.
    expect((upload.mock.calls[0] as unknown[])[2]).toEqual({ contentType: "image/webp" });
    expect(first.url).toContain("u1/avatar-1000.webp");
    expect(second.url).toContain("u1/avatar-2000.webp");
    expect(second.url).not.toBe(first.url);
    expect(update).toHaveBeenLastCalledWith({ avatar_url: second.url });
  });

  it("takes the extension from the validated MIME type, not the file name", async () => {
    const { upload } = wireStorage();
    const file = { type: "image/png", size: 1000, name: "evil.php" } as unknown as File;
    await uploadAvatar(file);
    expect((upload.mock.calls[0] as unknown[])[0]).toMatch(/^u1\/avatar-\d+\.png$/);
  });
});

describe("updateProfile validation", () => {
  const base = {
    full_name: "Wallace",
    username: "wallace",
    city: "",
    bio: "",
    instagram_handle: "",
    sports: ["running", "hiking"],
    notification_emails: true,
  };

  // Returns the array the stub records written rows into, so a test can assert
  // on the row itself and on whether anything was written at all.
  function stubWrite() {
    const rows: Record<string, unknown>[] = [];
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({ single: () => Promise.resolve({ data: null }) }),
      }),
      update: (row: Record<string, unknown>) => {
        rows.push(row);
        return { eq: () => Promise.resolve({ error: null }) };
      },
    });
    return rows;
  }

  it("rejects sports not in the list without writing", async () => {
    const update = vi.fn();
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null }) }) }),
      update,
    });
    const res = await updateProfile({ ...base, sports: ["running", "quidditch"] });
    expect(res.error).toBe("Choose activities from the list");
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects Boxing, which was removed from the list, without writing", async () => {
    const update = vi.fn();
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null }) }) }),
      update,
    });
    const res = await updateProfile({ ...base, sports: ["running", "Boxing"] });
    expect(res.error).toBe("Choose activities from the list");
    expect(update).not.toHaveBeenCalled();
  });

  it("normalizes to lowercase keys before validating and saving", async () => {
    const rows = stubWrite();
    const res = await updateProfile({ ...base, sports: ["Running", " HIKING ", "running"] });
    expect(res.error).toBeNull();
    expect(rows[0].sports).toEqual(["running", "hiking"]);
  });

  it("accepts the newly listed activities", async () => {
    const rows = stubWrite();
    const res = await updateProfile({
      ...base,
      sports: ["Padel", "yoga", "Pilates", "climbing"],
    });
    expect(res.error).toBeNull();
    expect(rows[0].sports).toEqual(["padel", "yoga", "pilates", "climbing"]);
  });

  it("rejects camping, which was removed from the list", async () => {
    stubWrite();
    const res = await updateProfile({ ...base, sports: ["hiking", "camping"] });
    expect(res.error).toBe("Choose activities from the list");
  });

  it("rejects an over-long bio", async () => {
    mockFrom.mockReturnValue({
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null }) }) }),
      update: vi.fn(),
    });
    const res = await updateProfile({ ...base, bio: "x".repeat(301) });
    expect(res.error).toBe("Bio is too long");
  });

  // City is optional and user-entered. The form's maxLength is a convenience,
  // so the action is the enforcement point, and these read the written row.
  it("stores the trimmed city", async () => {
    const rows = stubWrite();
    const res = await updateProfile({ ...base, city: "  Scottsdale  " });
    expect(res.error).toBeNull();
    expect(rows[0]).toMatchObject({ city: "Scottsdale" });
  });

  it("stores null for an empty or blank city, never an empty string", async () => {
    const rows = stubWrite();
    await updateProfile({ ...base, city: "" });
    await updateProfile({ ...base, city: "   " });
    expect(rows[0]).toMatchObject({ city: null });
    expect(rows[1]).toMatchObject({ city: null });
  });

  it("accepts a city exactly at the 40 character cap", async () => {
    const rows = stubWrite();
    const city = "a".repeat(40);
    const res = await updateProfile({ ...base, city });
    expect(res.error).toBeNull();
    expect(rows[0]).toMatchObject({ city });
  });

  it("rejects a city over the cap without writing, rather than truncating", async () => {
    const rows = stubWrite();
    const res = await updateProfile({ ...base, city: "a".repeat(41) });
    expect(res.error).toBe("City is too long");
    expect(rows).toHaveLength(0);
  });

  it("measures the cap after trimming, so padding does not cost characters", async () => {
    const rows = stubWrite();
    const res = await updateProfile({ ...base, city: `  ${"a".repeat(40)}  ` });
    expect(res.error).toBeNull();
    expect(rows[0]).toMatchObject({ city: "a".repeat(40) });
  });

  it("blocks unauthenticated callers before any city write", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const rows = stubWrite();
    const res = await updateProfile({ ...base, city: "Scottsdale" });
    expect(res.error).toBe("Not authenticated");
    expect(rows).toHaveLength(0);
  });
});

describe("updateUserLocation", () => {
  it("clamps coordinates to valid ranges before writing", async () => {
    const update = vi.fn(() => ({ eq: () => Promise.resolve({ error: null }) }));
    mockFrom.mockReturnValue({ update });

    const res = await updateUserLocation(200, -500);
    expect(res.error).toBeNull();
    expect(update).toHaveBeenCalledWith({ lat: 90, lng: -180 });
  });

  it("rejects non-finite coordinates", async () => {
    const update = vi.fn();
    mockFrom.mockReturnValue({ update });
    const res = await updateUserLocation(NaN, 0);
    expect(res.error).toBe("Invalid coordinates");
    expect(update).not.toHaveBeenCalled();
  });
});
