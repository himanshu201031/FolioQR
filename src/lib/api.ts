import { auth } from './firebase.ts';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiFetch<T>(
  path: string,
  options?: RequestInit & { requireAuth?: boolean }
): Promise<T> {
  const authHeaders = await getBearerHeader();
  if (options?.requireAuth && !authHeaders.Authorization) {
    throw new ApiError('Please sign in to continue.', 401);
  }

  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore non-JSON errors
    }
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as T;
}

export async function fetchAuthorizedText(path: string): Promise<string> {
  const authHeaders = await getBearerHeader();
  const res = await fetch(path, { headers: authHeaders });
  if (!res.ok) {
    throw new ApiError(`Failed to load resource (${res.status})`, res.status);
  }
  return res.text();
}

export async function downloadAuthorizedFile(path: string, filename: string): Promise<void> {
  const authHeaders = await getBearerHeader();
  const res = await fetch(path, { headers: authHeaders });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore
    }
    throw new ApiError(message, res.status);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function postAuthorizedDownload(
  path: string,
  payload: unknown,
  filename: string
): Promise<void> {
  const authHeaders = await getBearerHeader();
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore
    }
    throw new ApiError(message, res.status);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
