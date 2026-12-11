import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import LoginPage from "@/app/(auth)/login/page";

describe("LoginPage", () => {
  it("shows the tagline", () => {
    render(<LoginPage />);
    expect(screen.getByText("Hobbies are better with people.")).toBeInTheDocument();
    expect(screen.queryByText(/hobbies alone/i)).toBeNull();
  });

  it("sits optically above center with stepped spacing", () => {
    render(<LoginPage />);
    expect(screen.getByRole("main")).toHaveClass("pb-[10vh]");
    expect(screen.getByText("Hobbies are better with people.")).toHaveClass("mt-2");
    expect(screen.getByRole("button", { name: /continue with google/i })).toHaveClass("mt-8");
    expect(screen.getByText(/by continuing, you agree/i)).toHaveClass("mt-3");
  });
});
