import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import TeamMembersDialog from "./team-members-dialog";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  apiClient: { get: mocks.get },
}));

vi.mock("@/features/organizations/member.service", () => ({
  organizationMemberService: { list: mocks.list },
}));

describe("TeamMembersDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({
      success: true,
      data: {
        id: "team-1",
        name: "Engineering",
        members: [
          {
            userId: "user-1",
            role: "LEAD",
            user: {
              id: "user-1",
              name: "Sole Lead",
              email: "lead@example.com",
            },
          },
        ],
      },
    });
    mocks.list.mockResolvedValue([
      {
        id: "user-1",
        name: "Sole Lead",
        email: "lead@example.com",
        role: "OWNER",
        joinedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
  });

  it("prevents removing the last team lead", async () => {
    render(
      <TeamMembersDialog
        organizationId="org-1"
        teamId="team-1"
        organizationRole="OWNER"
        currentUserId="user-1"
        onClose={vi.fn()}
        onChanged={vi.fn()}
      />,
    );

    const removeButton = await screen.findByRole("button", {
      name: "Remove Sole Lead",
    });
    expect(removeButton).toBeDisabled();
    expect(
      screen.getByText(/keep at least one team lead/i),
    ).toBeVisible();
  });
});
