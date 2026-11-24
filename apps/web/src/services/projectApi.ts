import type { Project } from '@stageplot/shared';

export async function listProjects() {
  const response = await fetch('/api/v1/projects');
  if (!response.ok) throw new Error('Could not load projects');
  return response.json() as Promise<Array<{ id: string; name: string; venue: string; date: string; client: string; updated_at: string }>>;
}

export async function getProject(id: string) {
  const response = await fetch(`/api/v1/projects/${id}`);
  if (!response.ok) throw new Error('Could not load project');
  return response.json() as Promise<Project>;
}

export async function saveProject(project: Project) {
  const method = project.id ? 'PUT' : 'POST';
  const url = project.id ? `/api/v1/projects/${project.id}` : '/api/v1/projects';
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project)
  });
  if (!response.ok) throw new Error('Could not save project');
  return response.json() as Promise<Project>;
}

export async function duplicateProject(id: string) {
  const response = await fetch(`/api/v1/projects/${encodeURIComponent(id)}/duplicate`, { method: 'POST' });
  if (!response.ok) throw new Error('Could not duplicate project');
  return response.json() as Promise<Project>;
}

export async function createProject(project: Project) {
  const response = await fetch('/api/v1/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project)
  });
  if (!response.ok) throw new Error('Could not create project');
  return response.json() as Promise<Project>;
}
