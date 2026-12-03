import AcceptInvitationForm from "./accept-invitation-form";

export const instant = false;

type AcceptInvitationPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function AcceptInvitationPage({
  searchParams,
}: AcceptInvitationPageProps) {
  const { token } = await searchParams;

  return (
    <AcceptInvitationForm
      token={typeof token === "string" ? token : ""}
    />
  );
}
