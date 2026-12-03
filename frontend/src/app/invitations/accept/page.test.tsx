import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AcceptInvitationForm from "./accept-invitation-form";
import { ApiError } from "@/lib/api/types";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/lib/api/client", () => ({
  apiClient: { post: mocks.post },
}));

describe("AcceptInvitationPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits the invitation token and confirms acceptance", async () => {
    mocks.post.mockResolvedValueOnce({ success: true, data: {} });

    render(<AcceptInvitationForm token="invitation-token" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept invitation" }),
    );

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        "/invitations/accept",
        { token: "invitation-token" },
      );
    });
    expect(await screen.findByText("Invitation accepted")).toBeVisible();
  });

  it("offers sign-in and registration when the user is unauthenticated", async () => {
    mocks.post.mockRejectedValueOnce(new ApiError("Unauthorized", 401));

    render(<AcceptInvitationForm token="invitation-token" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept invitation" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Unauthorized");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login?next=%2Finvitations%2Faccept%3Ftoken%3Dinvitation-token",
    );
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute(
      "href",
      "/register?next=%2Finvitations%2Faccept%3Ftoken%3Dinvitation-token",
    );
  });

  it("offers an account switch when the signed-in email does not match", async () => {
    mocks.post.mockRejectedValueOnce(
      new ApiError("Invitation email does not match your account", 403),
    );

    render(<AcceptInvitationForm token="invitation-token" />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept invitation" }),
    );

    expect(
      await screen.findByText(/belongs to a different email account/i),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Switch account" })).toHaveAttribute(
      "href",
      "/login?next=%2Finvitations%2Faccept%3Ftoken%3Dinvitation-token",
    );
  });
});
