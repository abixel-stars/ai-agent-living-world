import type { AgentDef, NavKey, OwnerDef, ScheduleBlock } from '../types'

/** 4 AI agent di rumah. Provider/model fields are deliberately absent:
 *  no provider is connected, and the UI must say so honestly. */
export const AGENTS: AgentDef[] = [
  { id: 'bimo', name: 'Bimo', role: 'Programmer', team: 'Teknologi', personality: 'Fokus, senang memecahkan masalah.', demoTask: 'Tugas demo: merapikan komponen UI', color: '#4E7FA6', outfit: 'sweater', hair: 'short', skin: '#D9A06B', deskId: 'desk-1' },
  { id: 'rizky', name: 'Rizky', role: 'Planner', team: 'Teknologi', personality: 'Terstruktur, senang merancang alur kerja.', demoTask: 'Tugas demo: menyusun rencana kerja', color: '#4A7C59', outfit: 'sweater', hair: 'fade', skin: '#D9A06B', deskId: 'desk-2' },
  { id: 'ayu', name: 'Ayu', role: 'Audit', team: 'Data', personality: 'Teliti, bicara dengan angka.', demoTask: 'Tugas demo: memeriksa catatan aktivitas', color: '#7A6FB8', outfit: 'shirt', hair: 'bun', skin: '#EFC39A', deskId: 'desk-3' },
  { id: 'fajar', name: 'Fajar', role: 'Eksekutor', team: 'Operasional', personality: 'Sistematis, tidak mudah puas.', demoTask: 'Tugas demo: menjalankan daftar tugas', color: '#C99A2E', outfit: 'sweater', hair: 'short', skin: '#C98A54', deskId: 'desk-4' },
]

/** Abi, the human owner of the house. Fifth character, not an AI agent. */
export const OWNER: OwnerDef = {
  id: 'owner',
  name: 'Abi',
  displayName: 'Abi (Owner)',
  role: 'Owner, Agent Automation Corp',
  color: '#E8823F',
  outfit: 'jacket',
  hair: 'short',
  skin: '#E8B184',
}

/** Daily visual schedule per character. Times are virtual minutes since 07:00. */
export const SCHEDULES: Record<string, ScheduleBlock[]> = {
  bimo: [
    { start: 0, activity: 'walking', location: 'entrance', label: 'Tiba di rumah' },
    { start: 25, activity: 'typing', location: 'desk', label: 'Mengetik di meja kerja' },
    { start: 150, activity: 'thinking', location: 'desk', label: 'Berpikir di meja kerja' },
    { start: 210, activity: 'talking', location: 'tamu', label: 'Ngobrol di ruang tamu' },
    { start: 260, activity: 'typing', location: 'desk', label: 'Mengetik di meja kerja' },
    { start: 390, activity: 'break', location: 'dapur', label: 'Istirahat di dapur' },
    { start: 440, activity: 'typing', location: 'desk', label: 'Mengetik di meja kerja' },
    { start: 560, activity: 'talking', location: 'santai', label: 'Ngobrol di ruang santai' },
    { start: 620, activity: 'walking', location: 'gate', label: 'Pulang' },
  ],
  rizky: [
    { start: 0, activity: 'walking', location: 'entrance', label: 'Tiba di rumah' },
    { start: 25, activity: 'typing', location: 'desk', label: 'Menyusun rencana di meja kerja' },
    { start: 140, activity: 'thinking', location: 'desk', label: 'Merancang alur kerja' },
    { start: 200, activity: 'talking', location: 'dapur', label: 'Diskusi di ruang makan' },
    { start: 260, activity: 'typing', location: 'desk', label: 'Menyusun rencana di meja kerja' },
    { start: 400, activity: 'break', location: 'balkon', label: 'Istirahat di balkon' },
    { start: 450, activity: 'typing', location: 'desk', label: 'Menyusun rencana di meja kerja' },
    { start: 620, activity: 'walking', location: 'gate', label: 'Pulang' },
  ],
  ayu: [
    { start: 0, activity: 'walking', location: 'entrance', label: 'Tiba di rumah' },
    { start: 30, activity: 'typing', location: 'desk', label: 'Memeriksa di meja kerja' },
    { start: 130, activity: 'thinking', location: 'desk', label: 'Meneliti catatan' },
    { start: 200, activity: 'talking', location: 'tamu', label: 'Ngobrol di ruang tamu' },
    { start: 260, activity: 'typing', location: 'desk', label: 'Memeriksa di meja kerja' },
    { start: 380, activity: 'break', location: 'santai', label: 'Santai di ruang santai' },
    { start: 440, activity: 'typing', location: 'desk', label: 'Memeriksa di meja kerja' },
    { start: 615, activity: 'walking', location: 'gate', label: 'Pulang' },
  ],
  fajar: [
    { start: 0, activity: 'walking', location: 'entrance', label: 'Tiba di rumah' },
    { start: 30, activity: 'sitting', location: 'desk', label: 'Menjalankan tugas di meja kerja' },
    { start: 150, activity: 'thinking', location: 'desk', label: 'Menyusun langkah eksekusi' },
    { start: 220, activity: 'talking', location: 'dapur', label: 'Diskusi di ruang makan' },
    { start: 280, activity: 'sitting', location: 'desk', label: 'Menjalankan tugas di meja kerja' },
    { start: 390, activity: 'break', location: 'teras', label: 'Istirahat di teras' },
    { start: 440, activity: 'sitting', location: 'desk', label: 'Menjalankan tugas di meja kerja' },
    { start: 620, activity: 'walking', location: 'gate', label: 'Pulang' },
  ],
  owner: [
    { start: 0, activity: 'walking', location: 'entrance', label: 'Tiba di rumah' },
    { start: 30, activity: 'thinking', location: 'ownerDesk', label: 'Meninjau dari ruang kerja' },
    { start: 120, activity: 'talking', location: 'tamu', label: 'Menyapa di ruang tamu' },
    { start: 180, activity: 'sitting', location: 'ownerDesk', label: 'Bekerja di ruang kerja' },
    { start: 300, activity: 'lounging', location: 'santai', label: 'Santai di ruang santai' },
    { start: 380, activity: 'thinking', location: 'bedroom', label: 'Istirahat di kamar tidur' },
    { start: 460, activity: 'sitting', location: 'ownerDesk', label: 'Bekerja di ruang kerja' },
    { start: 620, activity: 'walking', location: 'gate', label: 'Pulang' },
  ],
}

export interface NavItem {
  key: NavKey
  label: string
  phase: 1 | 2 | 3 | 4 | 5 | 6 | 7
  note: string
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'world', label: 'World', phase: 1, note: 'Dunia 3D rumah' },
  { key: 'agents', label: 'Agents', phase: 1, note: '4 agent dan pemilik' },
  { key: 'tasks', label: 'Tasks', phase: 3, note: 'Orkestrasi tugas dan eksekusi AI' },
  { key: 'teams', label: 'Teams', phase: 3, note: 'Tim dan departemen' },
  { key: 'meetings', label: 'Meetings', phase: 4, note: 'Rapat antar agent' },
  { key: 'buildings', label: 'Rumah', phase: 1, note: 'Rumah 2 lantai dan ruangan' },
  { key: 'build', label: 'Build Mode', phase: 6, note: 'Editor rumah dan furnitur' },
  { key: 'analytics', label: 'Analytics', phase: 6, note: 'Statistik dari keadaan aplikasi' },
  { key: 'activity', label: 'Activity', phase: 1, note: 'Jejak aktivitas simulasi' },
  { key: 'settings', label: 'Settings', phase: 1, note: 'Pengaturan dunia dan akun' },
]

export const WORLD_NAME = 'Agent Automation Corp'
export const DAY_START_MINUTES = 7 * 60
