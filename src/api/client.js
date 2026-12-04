const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function fetchProfiles() {
  const data = await request('/profiles');
  return data.profiles;
}

export async function createProfile({ name, avatar }) {
  const data = await request('/profiles', {
    method: 'POST',
    body: JSON.stringify({ name, avatar }),
  });
  return data.profile;
}

export async function updateProfile(profileId, patch) {
  const data = await request(`/profiles/${encodeURIComponent(profileId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.profile;
}

export async function deleteProfile(profileId) {
  return request(`/profiles/${encodeURIComponent(profileId)}`, {
    method: 'DELETE',
  });
}

export async function fetchProfileProgress(profileId) {
  return request(`/profiles/${encodeURIComponent(profileId)}/progress`);
}

export async function recordAttempt(profileId, { char, mode, starsAwarded, totalMistakes = 0 }) {
  return request(`/profiles/${encodeURIComponent(profileId)}/attempts`, {
    method: 'POST',
    body: JSON.stringify({ char, mode, starsAwarded, totalMistakes }),
  });
}

export async function importProgress(profileId, progress) {
  return request(`/profiles/${encodeURIComponent(profileId)}/progress/import`, {
    method: 'POST',
    body: JSON.stringify({ progress }),
  });
}

export async function resetProgress(profileId) {
  return request(`/profiles/${encodeURIComponent(profileId)}/progress`, {
    method: 'DELETE',
  });
}

export async function fetchCurriculumBooks({ profileId = 'default', scope = 'xiezi' } = {}) {
  const params = new URLSearchParams({ profileId, scope });
  return request(`/curriculum/books?${params.toString()}`);
}

export async function fetchCurriculumBook(bookId, { scope = 'xiezi' } = {}) {
  const params = new URLSearchParams({ scope });
  return request(`/curriculum/books/${encodeURIComponent(bookId)}?${params.toString()}`);
}

export async function searchCurriculum(query, { scope = 'all', limit = 30 } = {}) {
  const params = new URLSearchParams({ q: query, scope, limit: String(limit) });
  return request(`/curriculum/search?${params.toString()}`);
}

export async function fetchCustomUnits() {
  const data = await request('/custom-units');
  return data.units || [];
}

export async function createCustomUnit({ title, description = '', characters = [] }) {
  const data = await request('/custom-units', {
    method: 'POST',
    body: JSON.stringify({ title, description, characters }),
  });
  return data.unit;
}

export async function updateCustomUnit(unitId, patch) {
  const data = await request(`/custom-units/${encodeURIComponent(unitId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.unit;
}

export async function addCharacterToCustomUnit(unitId, char) {
  const data = await request(`/custom-units/${encodeURIComponent(unitId)}/characters`, {
    method: 'POST',
    body: JSON.stringify({ char }),
  });
  return data.unit;
}

export async function removeCharacterFromCustomUnit(unitId, char) {
  const data = await request(
    `/custom-units/${encodeURIComponent(unitId)}/characters/${encodeURIComponent(char)}`,
    {
      method: 'DELETE',
    }
  );
  return data.unit;
}

export async function deleteCustomUnit(unitId) {
  return request(`/custom-units/${encodeURIComponent(unitId)}`, {
    method: 'DELETE',
  });
}
