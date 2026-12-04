import { casesApiUrl } from "@/lib/endpoints";
const KEY: string = (() => {
  const _v = process.env.SHARELOCK_API_KEY;
  if (!_v) throw new Error('SHARELOCK_API_KEY env var is required');
  return _v;
})();
const headers = { 'x-api-key': KEY, 'Content-Type': 'application/json' };

export async function getCases(userId: number) {
  const res = await fetch(`${casesApiUrl()}/cases?user_id=${userId}`, { headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`getCases failed: ${res.status}`);
  return res.json();
}

export async function getCase(caseId: number) {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}`, { headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`getCase failed: ${res.status}`);
  return res.json();
}

export async function createCase(userId: number, name: string, description?: string) {
  const res = await fetch(`${casesApiUrl()}/cases`, {
    method: 'POST', headers,
    body: JSON.stringify({ user_id: userId, name, description }),
  });
  if (!res.ok) throw new Error(`createCase failed: ${res.status}`);
  return res.json();
}

export async function deleteCase(caseId: number) {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}`, { method: 'DELETE', headers });
  return res.json();
}

export async function uploadFile(caseId: number, formData: FormData) {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}/files`, {
    method: 'POST',
    headers: { 'x-api-key': KEY },
    body: formData,
  });
  if (!res.ok) throw new Error(`uploadFile failed: ${res.status}`);
  return res.json();
}

export async function deleteFile(caseId: number, fileId: number) {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}/files/${fileId}`, { method: 'DELETE', headers });
  return res.json();
}

export async function getAnalysis(caseId: number) {
  const res = await fetch(`${casesApiUrl()}/cases/${caseId}/analysis`, { headers, cache: 'no-store' });
  if (!res.ok) throw new Error(`getAnalysis failed: ${res.status}`);
  return res.json();
}

export async function updateUser(userId: number, data: object) {
  const res = await fetch(`${casesApiUrl()}/users/${userId}`, {
    method: 'PATCH', headers, body: JSON.stringify(data),
  });
  return res.json();
}
