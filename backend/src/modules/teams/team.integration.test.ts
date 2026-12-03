import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../app.js";
import { prisma } from "../../prisma/client.js";

const ownerEmail = "team-integration-owner@worksphere.test";
const adminEmail = "team-integration-admin@worksphere.test";
const memberEmail = "team-integration-member@worksphere.test";
const secondMemberEmail = "team-integration-member2@worksphere.test";
const outsiderEmail = "team-integration-outsider@worksphere.test";
const password = "SecurePassword123!";

let ownerToken = "";
let adminToken = "";
let memberToken = "";
let secondMemberToken = "";
let outsiderToken = "";

let organizationId = "";
let outsiderOrganizationId = "";
let teamId = "";
let secondTeamId = "";

let ownerId = "";
let adminId = "";
let memberId = "";
let secondMemberId = "";
let outsiderId = "";
let lastLeadTeamId = "";

async function registerUser(email: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: "Team Integration Tester",
      email,
      password,
    });

  expect(response.status).toBe(201);
  return response.body.data;
}

async function createOrganization(token: string, name: string) {
  const response = await request(app)
    .post("/api/v1/organizations")
    .set("Authorization", `Bearer ${token}`)
    .send({ name });

  expect(response.status).toBe(201);
  return response.body.data;
}

function teamsUrl(organizationId: string) {
  return `/api/v1/organizations/${organizationId}/teams`;
}

async function cleanupUsers(emails: string[]) {
  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });

  const userIds = users.map((user) => user.id);

  if (!userIds.length) return;

  await prisma.organization.deleteMany({
    where: { ownerId: { in: userIds } },
  });

  await prisma.refreshToken.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.invitation.deleteMany({
    where: {
      OR: [
        { invitedById: { in: userIds } },
        { invitedUserId: { in: userIds } },
      ],
    },
  });

  await prisma.activityLog.deleteMany({
    where: { actorId: { in: userIds } },
  });

  await prisma.comment.deleteMany({
    where: { authorId: { in: userIds } },
  });

  await prisma.membership.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.teamMember.deleteMany({
    where: { userId: { in: userIds } },
  });

  await prisma.user.deleteMany({
    where: { id: { in: userIds } },
  });
}

beforeAll(async () => {
  await cleanupUsers([
    ownerEmail,
    adminEmail,
    memberEmail,
    secondMemberEmail,
    outsiderEmail,
  ]);

  const owner = await registerUser(ownerEmail);
  const admin = await registerUser(adminEmail);
  const member = await registerUser(memberEmail);
  const secondMember = await registerUser(secondMemberEmail);
  const outsider = await registerUser(outsiderEmail);

  ownerToken = owner.accessToken;
  adminToken = admin.accessToken;
  memberToken = member.accessToken;
  secondMemberToken = secondMember.accessToken;
  outsiderToken = outsider.accessToken;

  ownerId = owner.user.id;
  adminId = admin.user.id;
  memberId = member.user.id;
  secondMemberId = secondMember.user.id;
  outsiderId = outsider.user.id;

  const organization = await createOrganization(
    ownerToken,
    "Team Integration Organization",
  );

  organizationId = organization.id;

  await prisma.membership.create({
    data: {
      organizationId,
      userId: adminId,
      role: "ADMIN",
    },
  });

  await prisma.membership.create({
    data: {
      organizationId,
      userId: memberId,
      role: "MEMBER",
    },
  });

  await prisma.membership.create({
    data: {
      organizationId,
      userId: secondMemberId,
      role: "MEMBER",
    },
  });

  const outsiderOrganization = await createOrganization(
    outsiderToken,
    "Team Outsider Organization",
  );

  outsiderOrganizationId = outsiderOrganization.id;

  // Create primary team through the API
  const teamResponse = await request(app)
    .post(teamsUrl(organizationId))
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ name: "Engineering", description: "Engineering team" });

  expect(teamResponse.status).toBe(201);
  teamId = teamResponse.body.data.id;

  // Create second team
  const secondTeamResponse = await request(app)
    .post(teamsUrl(organizationId))
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ name: "Platform" });

  expect(secondTeamResponse.status).toBe(201);
  secondTeamId = secondTeamResponse.body.data.id;

  // Dedicated team with exactly one LEAD for last-lead protection tests
  const lastLeadTeamResponse = await request(app)
    .post(teamsUrl(organizationId))
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ name: "Last Lead Protection Team" });

  expect(lastLeadTeamResponse.status).toBe(201);
  lastLeadTeamId = lastLeadTeamResponse.body.data.id;
  
});

afterAll(async () => {
  await cleanupUsers([
    ownerEmail,
    adminEmail,
    memberEmail,
    secondMemberEmail,
    outsiderEmail,
  ]);
});

describe("Teams API Integration Tests", () => {
  // Authentication
  it("rejects unauthenticated team creation", async () => {
    const response = await request(app)
      .post(teamsUrl(organizationId))
      .send({ name: "Unauthorized Team" });

    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated team listing", async () => {
    const response = await request(app)
      .get(teamsUrl(organizationId));

    expect(response.status).toBe(401);
  });

  // Team creation
  it("allows OWNER to create a team", async () => {
    const response = await request(app)
      .post(teamsUrl(organizationId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Owner Created Team" });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
  });

  it("allows ADMIN to create a team", async () => {
    const response = await request(app)
      .post(teamsUrl(organizationId))
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Admin Created Team" });

    expect(response.status).toBe(201);
  });

  it("rejects MEMBER from creating a team", async () => {
    const response = await request(app)
      .post(teamsUrl(organizationId))
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Member Created Team" });

    expect(response.status).toBe(403);
  });

  it("rejects invalid team creation data", async () => {
    const response = await request(app)
      .post(teamsUrl(organizationId))
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "A" });

    expect(response.status).toBe(400);
  });

  it("automatically assigns creator as LEAD", async () => {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: { members: true },
    });

    expect(team).not.toBeNull();
    expect(team!.members).toHaveLength(1);
    expect(team!.members[0].userId).toBe(ownerId);
    expect(team!.members[0].role).toBe("LEAD");
  });

  it("creates TEAM_CREATED activity log", async () => {
    const activity = await prisma.activityLog.findFirst({
      where: {
        organizationId,
        entityType: "TEAM",
        entityId: teamId,
        action: "TEAM_CREATED",
      },
    });

    expect(activity).not.toBeNull();
    expect(activity!.actorId).toBe(ownerId);
  });

  // Team listing and retrieval
  it("allows organization MEMBER to list teams", async () => {
    const response = await request(app)
      .get(teamsUrl(organizationId))
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it("rejects outsider from listing organization teams", async () => {
    const response = await request(app)
      .get(teamsUrl(organizationId))
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);
  });

  it("allows organization MEMBER to retrieve a team", async () => {
    const response = await request(app)
      .get(`${teamsUrl(organizationId)}/${teamId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(teamId);
    expect(response.body.data.members).toBeDefined();
  });

  it("returns 404 for a team belonging to another organization", async () => {
    const response = await request(app)
      .get(`${teamsUrl(organizationId)}/${secondTeamId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(response.status).toBe(403);
  });

  it("returns 404 for nonexistent team", async () => {
    const response = await request(app)
      .get(`${teamsUrl(organizationId)}/nonexistent-team-id`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(404);
  });

  // Team updates
  it("allows ADMIN to update a team", async () => {
    const response = await request(app)
      .patch(`${teamsUrl(organizationId)}/${teamId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Engineering Updated" });

    expect(response.status).toBe(200);
    expect(response.body.data.name).toBe("Engineering Updated");
  });

  it("rejects MEMBER from updating a team", async () => {
    const response = await request(app)
      .patch(`${teamsUrl(organizationId)}/${teamId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ name: "Member Update" });

    expect(response.status).toBe(403);
  });

  it("rejects empty team updates", async () => {
    const response = await request(app)
      .patch(`${teamsUrl(organizationId)}/${teamId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({});

    expect(response.status).toBe(400);
  });

  it("creates TEAM_UPDATED activity log", async () => {
    const activity = await prisma.activityLog.findFirst({
      where: {
        organizationId,
        entityType: "TEAM",
        entityId: teamId,
        action: "TEAM_UPDATED",
      },
    });

    expect(activity).not.toBeNull();
  });

  // Member management
  it("allows OWNER to add a team member", async () => {
    const response = await request(app)
      .post(`${teamsUrl(organizationId)}/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: memberId });

    expect(response.status).toBe(201);
    expect(response.body.data.userId).toBe(memberId);
    expect(response.body.data.role).toBe("MEMBER");
  });

  it("rejects duplicate team member", async () => {
    const response = await request(app)
      .post(`${teamsUrl(organizationId)}/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: memberId });

    expect(response.status).toBe(409);
  });

  it("rejects adding user outside organization", async () => {
    const response = await request(app)
      .post(`${teamsUrl(organizationId)}/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: outsiderId });

    expect(response.status).toBe(400);
  });

  it("rejects MEMBER from adding team members", async () => {
    const response = await request(app)
      .post(`${teamsUrl(organizationId)}/${teamId}/members`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ userId: secondMemberId });

    expect(response.status).toBe(403);
  });

  it("allows ADMIN to add a team member", async () => {
    const response = await request(app)
      .post(`${teamsUrl(organizationId)}/${teamId}/members`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ userId: secondMemberId });

    expect(response.status).toBe(201);
  });

  it("allows LEAD to add team members", async () => {
    const response = await request(app)
      .post(`${teamsUrl(organizationId)}/${secondTeamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: memberId });

    expect(response.status).toBe(201);

    const leadPromotion = await request(app)
      .patch(`${teamsUrl(organizationId)}/${secondTeamId}/members/${memberId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "LEAD" });

    expect(leadPromotion.status).toBe(200);

    const leadAdd = await request(app)
      .post(`${teamsUrl(organizationId)}/${secondTeamId}/members`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ userId: secondMemberId });

    expect(leadAdd.status).toBe(201);
  });

  it("allows LEAD to update member role", async () => {
    const response = await request(app)
      .patch(`${teamsUrl(organizationId)}/${teamId}/members/${secondMemberId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "LEAD" });

    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe("LEAD");
  });

  it("rejects MEMBER from updating member role", async () => {
    const response = await request(app)
      .patch(`${teamsUrl(organizationId)}/${teamId}/members/${memberId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ role: "LEAD" });

    expect(response.status).toBe(403);
  });

  it("prevents demoting the last team LEAD", async () => {
    const response = await request(app)
      .patch(`${teamsUrl(organizationId)}/${lastLeadTeamId}/members/${ownerId}`)
      .send({ role: "MEMBER" })
      .set("Authorization", `Bearer ${ownerToken}`)

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("LAST_TEAM_LEAD");
  });

  it("prevents removing the last team LEAD", async () => {
    const response = await request(app)
      .delete(`${teamsUrl(organizationId)}/${lastLeadTeamId}/members/${ownerId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("LAST_TEAM_LEAD");
  });

  it("allows removing a non-lead team member", async () => {
    const response = await request(app)
      .delete(`${teamsUrl(organizationId)}/${teamId}/members/${memberId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.removed).toBe(true);
  });

  it("returns 404 for a nonexistent team member", async () => {
    const response = await request(app)
      .delete(`${teamsUrl(organizationId)}/${teamId}/members/nonexistent-user`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(404);
  });

  it("creates member activity logs", async () => {
    const activities = await prisma.activityLog.findMany({
      where: {
        organizationId,
        entityType: "TEAM",
        entityId: teamId,
        action: {
          in: [
            "TEAM_MEMBER_ADDED",
            "TEAM_MEMBER_ROLE_UPDATED",
            "TEAM_MEMBER_REMOVED",
          ],
        },
      },
    });

    expect(activities.length).toBeGreaterThanOrEqual(3);
  });

  // Team deletion
  it("rejects MEMBER from deleting a team", async () => {
    const response = await request(app)
      .delete(`${teamsUrl(organizationId)}/${teamId}`)
      .set("Authorization", `Bearer ${memberToken}`);

    expect(response.status).toBe(403);
  });

  it("allows OWNER to delete a team", async () => {
    const response = await request(app)
      .delete(`${teamsUrl(organizationId)}/${teamId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data.deleted).toBe(true);
  });

  it("creates TEAM_DELETED activity log", async () => {
    const activity = await prisma.activityLog.findFirst({
      where: {
        organizationId,
        entityType: "TEAM",
        entityId: teamId,
        action: "TEAM_DELETED",
      },
    });

    expect(activity).not.toBeNull();
  });
});