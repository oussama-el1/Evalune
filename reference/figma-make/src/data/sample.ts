export type ExamStatus = 'Draft' | 'Published' | 'Open' | 'Closed' | 'In review' | 'Results published'
export type AttemptStatus = 'Invited' | 'Ready' | 'In progress' | 'Disconnected' | 'Locked' | 'Submitted' | 'Flagged' | 'Graded'
export type Notice = { id: string; title: string; body: string; time: string; unread: boolean; kind: 'invite' | 'alert' | 'update' | 'result' | 'message'; to: string }

export type Exam = { id: string; code: string; title: string; course: string; status: ExamStatus; type: 'Remote' | 'On-site'; date: string; window: string; duration: number; questions: number; points: number; students: number; submitted: number; owner: string; group: string; avg?: number }

export const exams: Exam[] = [
  { id: 'cell-bio-midterm', code: 'K7Q-4MP', title: 'Cell Biology — Midterm', course: 'BIO 214', status: 'Open', type: 'Remote', date: 'Thu 1 Oct 2026', window: '09:00 – 17:00', duration: 90, questions: 32, points: 60, students: 48, submitted: 17, owner: 'Dr. Amara Okafor', group: 'BIO 214 · Section A' },
  { id: 'organic-chem-lab', code: 'R2H-8ZT', title: 'Organic Chemistry Lab Practical', course: 'CHEM 305', status: 'Published', type: 'On-site', date: 'Tue 6 Oct 2026', window: '10:30 fixed start', duration: 60, questions: 18, points: 40, students: 26, submitted: 0, owner: 'Dr. Amara Okafor', group: 'CHEM 305' },
  { id: 'genetics-quiz-3', code: 'M4C-1WX', title: 'Genetics Quiz 3: Linkage', course: 'BIO 221', status: 'In review', type: 'Remote', date: 'Mon 28 Sep 2026', window: '08:00 – 20:00', duration: 30, questions: 12, points: 20, students: 61, submitted: 59, owner: 'Dr. Amara Okafor', group: 'BIO 221', avg: 14.2 },
  { id: 'ecology-final', code: 'T9B-6LN', title: 'Ecology Final Examination', course: 'BIO 330', status: 'Draft', type: 'On-site', date: 'Not scheduled', window: '—', duration: 120, questions: 41, points: 100, students: 0, submitted: 0, owner: 'Dr. Amara Okafor', group: 'BIO 330' },
  { id: 'biochem-unit-2', code: 'P3D-7YV', title: 'Biochemistry Unit 2 Test', course: 'BIO 240', status: 'Results published', type: 'Remote', date: 'Fri 18 Sep 2026', window: '13:00 – 15:00', duration: 75, questions: 25, points: 50, students: 44, submitted: 44, owner: 'Jonas Lindqvist', group: 'BIO 240', avg: 36.8 },
  { id: 'microbio-entry', code: 'H8F-2QS', title: 'Microbiology Entry Assessment', course: 'BIO 150', status: 'Closed', type: 'Remote', date: 'Wed 23 Sep 2026', window: '09:00 – 12:00', duration: 45, questions: 20, points: 30, students: 112, submitted: 108, owner: 'Jonas Lindqvist', group: 'BIO 150' },
  { id: 'stats-for-bio', code: 'W5N-3KA', title: 'Statistics for Biologists — Quiz 1', course: 'BIO 201', status: 'Draft', type: 'Remote', date: 'Not scheduled', window: '—', duration: 40, questions: 9, points: 18, students: 0, submitted: 0, owner: 'Dr. Amara Okafor', group: 'BIO 201' },
  { id: 'anatomy-practical', code: 'B6J-9RE', title: 'Human Anatomy Practical I', course: 'BIO 260', status: 'Published', type: 'On-site', date: 'Mon 12 Oct 2026', window: '14:00 fixed start', duration: 50, questions: 30, points: 45, students: 38, submitted: 0, owner: 'Marta Ferreira', group: 'BIO 260' },
]
export const examById = (id?: string) => exams.find(e => e.id === id) || exams[0]

export type LiveStudent = { id: string; name: string; sid: string; status: AttemptStatus; answered: number; total: number; left: string; conn: 'Stable' | 'Weak' | 'Offline'; loc: 'Passed' | 'Failed' | 'Admitted' | 'Not required'; violations: number; alert?: string; updated: string }
export const liveStudents: LiveStudent[] = [
  { id: 's1', name: 'Léa Moreau', sid: '22B0417', status: 'In progress', answered: 21, total: 32, left: '38:12', conn: 'Stable', loc: 'Not required', violations: 0, updated: '4 s ago' },
  { id: 's2', name: 'Tomás Rivera', sid: '22B0388', status: 'Locked', answered: 14, total: 32, left: '41:50', conn: 'Stable', loc: 'Not required', violations: 3, alert: 'FULLSCREEN_EXIT', updated: '12 s ago' },
  { id: 's3', name: 'Hana Sato', sid: '22B0502', status: 'Submitted', answered: 32, total: 32, left: '—', conn: 'Stable', loc: 'Not required', violations: 0, updated: '6 min ago' },
  { id: 's4', name: 'Kwame Mensah', sid: '22B0291', status: 'Disconnected', answered: 18, total: 32, left: '44:03', conn: 'Offline', loc: 'Not required', violations: 1, alert: 'DISCONNECTED', updated: '48 s ago' },
  { id: 's5', name: 'Ingrid Halvorsen', sid: '22B0163', status: 'In progress', answered: 27, total: 32, left: '22:40', conn: 'Weak', loc: 'Not required', violations: 1, alert: 'TAB_HIDDEN', updated: '2 s ago' },
  { id: 's6', name: 'Arjun Patel', sid: '22B0455', status: 'Flagged', answered: 32, total: 32, left: '—', conn: 'Stable', loc: 'Not required', violations: 2, alert: 'SIMILAR_ANSWERS', updated: '9 min ago' },
  { id: 's7', name: 'Sofia Nowak', sid: '22B0610', status: 'Ready', answered: 0, total: 32, left: '90:00', conn: 'Stable', loc: 'Not required', violations: 0, updated: '20 s ago' },
  { id: 's8', name: 'Daniel Cohen', sid: '22B0077', status: 'In progress', answered: 9, total: 32, left: '61:18', conn: 'Stable', loc: 'Not required', violations: 0, updated: '3 s ago' },
  { id: 's9', name: 'Mei Lin Zhang', sid: '22B0344', status: 'Graded', answered: 32, total: 32, left: '—', conn: 'Stable', loc: 'Not required', violations: 0, updated: '1 h ago' },
  { id: 's10', name: 'Oluwaseun Adeyemi', sid: '22B0522', status: 'Invited', answered: 0, total: 32, left: '—', conn: 'Offline', loc: 'Not required', violations: 0, updated: '—' },
  { id: 's11', name: 'Clara Bianchi', sid: '22B0199', status: 'In progress', answered: 16, total: 32, left: '47:55', conn: 'Stable', loc: 'Not required', violations: 1, alert: 'COPY_ATTEMPT', updated: '7 s ago' },
  { id: 's12', name: 'Yusuf Demir', sid: '22B0480', status: 'In progress', answered: 24, total: 32, left: '30:02', conn: 'Stable', loc: 'Not required', violations: 0, updated: '1 s ago' },
]

export const users = [
  { id: 'u1', name: 'Dr. Amara Okafor', email: 'a.okafor@northfield.edu', role: 'Teacher', orgs: 'Northfield University', provider: 'Google', last: '2 min ago', status: 'Active' },
  { id: 'u2', name: 'Jonas Lindqvist', email: 'j.lindqvist@northfield.edu', role: 'Teacher', orgs: 'Northfield University', provider: 'Email', last: '1 h ago', status: 'Active' },
  { id: 'u3', name: 'Léa Moreau', email: 'lea.moreau@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '4 s ago', status: 'Active' },
  { id: 'u4', name: 'Marta Ferreira', email: 'm.ferreira@lisbon-polytechnic.pt', role: 'Teacher', orgs: 'Lisbon Polytechnic, Northfield University', provider: 'Google', last: 'Yesterday', status: 'Active' },
  { id: 'u5', name: 'Tomás Rivera', email: 't.rivera@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Email', last: '12 s ago', status: 'Active' },
  { id: 'u6', name: 'Priya Raman', email: 'priya.raman@evalune.com', role: 'Admin', orgs: '—', provider: 'Email', last: 'Now', status: 'Active' },
  { id: 'u7', name: 'Henrik Bauer', email: 'h.bauer@rheinschule.de', role: 'Teacher', orgs: 'Rheinschule Köln', provider: '42', last: '9 days ago', status: 'Suspended' },
  { id: 'u8', name: 'Kwame Mensah', email: 'k.mensah@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Google', last: '48 s ago', status: 'Active' },
  { id: 'u9', name: 'Aiko Tanaka', email: 'aiko.t@kyoto-ia.jp', role: 'Teacher', orgs: 'Kyoto Institute of Arts', provider: 'Email', last: '3 days ago', status: 'Pending verification' },
  { id: 'u10', name: 'Hana Sato', email: 'hana.sato@student.northfield.edu', role: 'Student', orgs: '—', provider: '42', last: '6 min ago', status: 'Active' },
  { id: 'u11', name: 'Rafael Domínguez', email: 'r.dominguez@unimad.es', role: 'Teacher', orgs: 'Universidad de Madrid Norte', provider: 'Google', last: '5 h ago', status: 'Active' },
  { id: 'u12', name: 'Ingrid Halvorsen', email: 'ingrid.h@student.northfield.edu', role: 'Student', orgs: '—', provider: 'Email', last: '2 s ago', status: 'Active' },
]

export const orgs = [
  { id: 'northfield', name: 'Northfield University — Life Sciences', owner: 'Dr. Amara Okafor', members: 14, exams: 86, status: 'Active', created: 'Feb 2025' },
  { id: 'lisbon', name: 'Lisbon Polytechnic', owner: 'Marta Ferreira', members: 9, exams: 41, status: 'Active', created: 'Sep 2025' },
  { id: 'rhein', name: 'Rheinschule Köln', owner: 'Henrik Bauer', members: 4, exams: 12, status: 'Suspended', created: 'Jan 2026' },
  { id: 'kyoto', name: 'Kyoto Institute of Arts', owner: 'Aiko Tanaka', members: 2, exams: 0, status: 'Pending', created: 'Sep 2026' },
  { id: 'madrid', name: 'Universidad de Madrid Norte', owner: 'Rafael Domínguez', members: 22, exams: 133, status: 'Active', created: 'Nov 2024' },
]

export const members = [
  { name: 'Dr. Amara Okafor', email: 'a.okafor@northfield.edu', role: 'Owner', exams: 31, joined: 'Feb 2025', state: 'Active' },
  { name: 'Jonas Lindqvist', email: 'j.lindqvist@northfield.edu', role: 'Member', exams: 22, joined: 'Mar 2025', state: 'Active' },
  { name: 'Marta Ferreira', email: 'm.ferreira@lisbon-polytechnic.pt', role: 'Member', exams: 8, joined: 'Jan 2026', state: 'Active' },
  { name: 'Samuel Achebe', email: 's.achebe@northfield.edu', role: 'Member', exams: 0, joined: '—', state: 'Invite pending' },
  { name: 'Elena Petrova', email: 'e.petrova@northfield.edu', role: 'Member', exams: 0, joined: '—', state: 'Invite expired' },
]

export type Q = { n: number; type: 'Single choice' | 'Multiple choice' | 'Short answer'; text: string; options?: string[]; correct?: number[]; points: number; tags: string[]; difficulty: 'Easy' | 'Medium' | 'Hard'; status?: 'OK' | 'Check' | 'Error'; issue?: string; reference?: string }
export const questions: Q[] = [
  { n: 1, type: 'Single choice', text: 'Which organelle is the primary site of ATP synthesis in eukaryotic cells?', options: ['Golgi apparatus', 'Mitochondrion', 'Lysosome', 'Smooth endoplasmic reticulum'], correct: [1], points: 1, tags: ['Organelles'], difficulty: 'Easy', status: 'OK' },
  { n: 2, type: 'Multiple choice', text: 'Select every structure found in plant cells but not in animal cells.', options: ['Cell wall', 'Chloroplast', 'Centrioles', 'Large central vacuole', 'Ribosomes'], correct: [0, 1, 3], points: 3, tags: ['Cell types'], difficulty: 'Medium', status: 'Check', issue: 'Answer key suggested by import assistant. Confirm before saving.' },
  { n: 3, type: 'Short answer', text: 'Explain why the fluid mosaic model describes membranes as "fluid". Refer to lipid behaviour in your answer.', points: 4, tags: ['Membranes'], difficulty: 'Medium', status: 'OK', reference: 'Phospholipids and many proteins move laterally within the bilayer; unsaturated fatty acid tails and cholesterol regulate this movement, so the membrane behaves like a two-dimensional fluid rather than a rigid structure.' },
  { n: 4, type: 'Single choice', text: 'During which phase of mitosis do sister chromatids separate?', options: ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'], correct: [], points: 1, tags: ['Cell division'], difficulty: 'Easy', status: 'Error', issue: 'No correct answer marked in the source document.' },
  { n: 5, type: 'Single choice', text: 'What is the approximate thickness of a plasma membrane?', options: ['0.7–1 nm', '7–10 nm', '70–100 nm'], correct: [1], points: 1, tags: ['Membranes'], difficulty: 'Hard', status: 'Check', issue: 'Only 3 options detected. The source table may have lost a row.' },
  { n: 6, type: 'Short answer', text: 'Describe one difference between active transport and facilitated diffusion.', points: 2, tags: ['Transport'], difficulty: 'Easy', status: 'OK', reference: 'Active transport requires energy (usually ATP) and can move substances against their concentration gradient; facilitated diffusion is passive and only moves substances down the gradient.' },
  { n: 7, type: 'Multiple choice', text: 'Which of the following are components of the cytoskeleton?', options: ['Microtubules', 'Intermediate filaments', 'Actin filaments', 'Peroxisomes'], correct: [0, 1, 2], points: 2, tags: ['Cytoskeleton'], difficulty: 'Medium', status: 'OK' },
  { n: 8, type: 'Short answer', text: '', points: 0, tags: [], difficulty: 'Medium', status: 'Error', issue: 'Question text is empty and points are missing (row 14 in CSV).' },
]

export const seedNotifications: Notice[] = [
  { id: 'a1', title: 'Integrity alert: Tomás Rivera', body: 'Attempt locked after 3 FULLSCREEN_EXIT events in Cell Biology — Midterm.', time: '12 s ago', unread: true, kind: 'alert', to: '/teacher/exams/cell-bio-midterm/monitor' },
  { id: 'a2', title: '2 answers need review', body: 'Genetics Quiz 3 has 2 low-confidence short answers.', time: '18 min ago', unread: true, kind: 'update', to: '/teacher/exams/genetics-quiz-3/grading' },
  { id: 'a3', title: 'Marta Ferreira joined Northfield University', body: 'Member role. Invited by Dr. Amara Okafor.', time: 'Yesterday', unread: false, kind: 'update', to: '/teacher/organization/members' },
  { id: 'a4', title: 'Import complete', body: 'cell-bio-midterm.docx — 32 questions parsed.', time: 'Mon 28 Sep', unread: false, kind: 'update', to: '/teacher/exams/new/preview' },
]
export const studentNotifications: Notice[] = [
  { id: 'b1', title: 'Results published: Biochemistry Unit 2 Test', body: 'Your score and corrections are available.', time: '2 h ago', unread: true, kind: 'result', to: '/student/results/biochem-unit-2' },
  { id: 'b2', title: 'Exam opens in 15 minutes', body: 'Cell Biology — Midterm. The lobby is open.', time: '15 min ago', unread: true, kind: 'invite', to: '/student/exams/cell-bio-midterm' },
  { id: 'b3', title: 'Invitation approved', body: 'Dr. Amara Okafor approved your request for Organic Chemistry Lab Practical.', time: 'Yesterday', unread: false, kind: 'invite', to: '/student/exams/organic-chem-lab' },
]

export const audit = [
  { t: '1 Oct 2026 · 09:42', actor: 'Priya Raman', action: 'Changed role', target: 'Marta Ferreira', detail: 'Student → Teacher', id: 'AUD-20931' },
  { t: '1 Oct 2026 · 09:10', actor: 'Priya Raman', action: 'Suspended user', target: 'Henrik Bauer', detail: 'Reason: Repeated policy violation reports', id: 'AUD-20930' },
  { t: '30 Sep 2026 · 17:55', actor: 'Daniel Okoro', action: 'Deleted organization', target: 'Test Org Staging', detail: 'Confirmed by typed name', id: 'AUD-20927' },
  { t: '30 Sep 2026 · 11:02', actor: 'Priya Raman', action: 'Reactivated user', target: 'Clara Bianchi', detail: 'Appeal accepted', id: 'AUD-20921' },
  { t: '29 Sep 2026 · 15:30', actor: 'Daniel Okoro', action: 'Edited user', target: 'Rafael Domínguez', detail: 'Email updated', id: 'AUD-20914' },
]

export const integrityEvents = [
  { t: '09:13:40', type: 'DISCONNECTED', sev: 'Low', dur: '22 s', detail: 'Heartbeat missed for 22 seconds.' },
  { t: '09:14:02', type: 'RECONNECTED', sev: 'Info', dur: '—', detail: 'Session resumed on same device. 2 queued answers synced.' },
  { t: '09:31:18', type: 'TAB_HIDDEN', sev: 'Medium', dur: '6 s', detail: 'Document hidden while on question 12.' },
  { t: '09:44:51', type: 'FULLSCREEN_EXIT', sev: 'High', dur: '11 s', detail: 'Exited fullscreen. Questions hidden until return.' },
  { t: '09:47:03', type: 'SHORTCUT_BLOCKED', sev: 'Medium', dur: '—', detail: 'Ctrl+P blocked.' },
  { t: '09:52:30', type: 'FULLSCREEN_EXIT', sev: 'High', dur: '4 s', detail: 'Third violation. Attempt locked by policy.' },
  { t: '09:53:10', type: 'TEACHER_ACTION', sev: 'Info', dur: '—', detail: 'Unlocked by Dr. Amara Okafor with message.' },
  { t: '10:21:44', type: 'SIMILAR_ANSWERS', sev: 'Medium', dur: '—', detail: 'Q3 answer 84% similar to Arjun Patel.' },
]
