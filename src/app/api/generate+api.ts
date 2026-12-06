export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  const { handle } = await import('../../../functions/generate');
  console.info('[photo] generation request received by Expo development server');
  return handle(request);
}
