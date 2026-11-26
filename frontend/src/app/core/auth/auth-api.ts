export const apiBaseUrl = `${window.location.protocol}//${window.location.hostname}:8080/api/v1`;

export async function apiErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json() as { detail?: string; message?: string };
    return body.detail || body.message || fallback;
  } catch {
    return fallback;
  }
}
