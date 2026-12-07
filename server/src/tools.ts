import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.js'

/**
 * Allowlisted tools only, executed server-side. There is deliberately
 * NO tool that sends email, publishes anything, deletes anything, or
 * runs shell commands. External actions need a future approval-gated
 * tool; they are not available in this phase.
 *
 * Tool calls are audited through the task event log (tool.executing and
 * tool.completed with the tool name and a short args summary). Secrets
 * are never logged: tool arguments here are only subtask titles and
 * built-in note names.
 */

export const TOOL_NAMES = ['write_artifact', 'read_note', 'list_files'] as const

const NOTES: Record<string, string> = {
  house:
    'Rumah Agent Automation Corp: rumah dua lantai. Lantai 1: ruang tamu dan ruang makan. ' +
    'Lantai 2: ruang kerja empat agent. Tidak ada lift, akses antar lantai lewat tangga.',
  team:
    'Tim: Bimo (Programmer), Rizky (Planner), Ayu (Audit), Fajar (Eksekutor). Pemilik rumah: Abi.',
  rules:
    'Aturan kerja: setiap tugas dicatat sebagai artefak teks. ' +
    'Tidak ada tindakan eksternal seperti email atau publikasi tanpa persetujuan pemilik.',
}

/**
 * Returns one of the built-in knowledge notes about the house and the
 * team. No filesystem reads are performed.
 */
export function readNote(topic?: string): string {
  const key = (topic ?? '').trim().toLowerCase()
  if (key.includes('tim') || key.includes('team') || key.includes('agent')) return NOTES.team
  if (key.includes('aturan') || key.includes('rule')) return NOTES.rules
  if (key.includes('rumah') || key.includes('house')) return NOTES.house
  return `${NOTES.house}\n${NOTES.team}`
}

/**
 * Lists the top-level entries of the server workspace directory only.
 * Any subpath that would escape the workspace root is refused.
 */
export function listFiles(subpath = ''): string[] {
  const root = path.resolve(config.workspaceDir)
  const target = path.resolve(root, subpath)
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    throw new Error('Jalur di luar workspace ditolak.')
  }
  try {
    return fs.readdirSync(target).sort()
  } catch {
    return []
  }
}

/** Runs a tool with a hard timeout. The timeout error names the tool only. */
export async function withToolTimeout<T>(
  work: () => Promise<T>,
  timeoutMs: number,
  toolName: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Alat ${toolName} kehabisan waktu setelah ${timeoutMs} ms.`)),
          timeoutMs,
        )
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** write_artifact: appends one titled section to the in-progress artifact. */
export function appendArtifactSection(buffer: string, title: string, text: string): string {
  const section = `## ${title}\n${text}`
  return buffer === '' ? section : `${buffer}\n\n${section}`
}
