import { redirect } from 'next/navigation';

export default async function LegacyPostDetailRedirect({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  redirect(`/content/${postId}`);
}
