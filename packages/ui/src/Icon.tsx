/* Evalune icon family: 20px grid, 1.75 stroke, square caps. */
const paths = {
  home: 'M3.5 9.5L10 4l6.5 5.5V16a.5.5 0 0 1-.5.5h-4v-4h-4v4H4a.5.5 0 0 1-.5-.5z',
  exams: 'M5 3.5h10v13H5zM8 7.5h4M8 10.5h4M8 13.5h2',
  bank: 'M3.5 5.5h13M3.5 10h13M3.5 14.5h13M6 3v4M10 7.5v5M14 12v4.5',
  invite: 'M3 5.5h14v9H3zM3 5.5l7 5 7-5',
  live: 'M10 10m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M5.5 5.5a6.5 6.5 0 0 0 0 9M14.5 5.5a6.5 6.5 0 0 1 0 9',
  grading: 'M4 16l2.5-.5L15 7l-2-2-8.5 8.5zM12 6l2 2',
  shield: 'M10 3l6 2.5V10c0 3.5-2.6 6-6 7-3.4-1-6-3.5-6-7V5.5z',
  results: 'M4 16.5V9M8 16.5V4M12 16.5v-6M16 16.5V7',
  analytics: 'M3.5 16.5h13M4.5 13l4-4 3 3 4.5-5.5',
  users: 'M7.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 16c0-2.5 2-4.5 4.5-4.5S12 13.5 12 16M13 4.2a2.5 2.5 0 0 1 0 4.6M14.5 11.8c1.5.6 2.5 2.2 2.5 4.2',
  org: 'M3.5 16.5h13M5 16.5V7l5-3.5L15 7v9.5M8 16.5v-4h4v4',
  settings: 'M8 4.3L8.2 2.1L11.8 2.1L12 4.3A6 6 0 0 1 13.9 5.4L16 4.5L17.7 7.6L15.9 8.9A6 6 0 0 1 15.9 11.1L17.7 12.4L16 15.5L13.9 14.6A6 6 0 0 1 12 15.7L11.8 17.9L8.2 17.9L8 15.7A6 6 0 0 1 6.1 14.6L4 15.5L2.3 12.4L4.1 11.1A6 6 0 0 1 4.1 8.9L2.3 7.6L4 4.5L6.1 5.4A6 6 0 0 1 8 4.3zM10 12.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8z',
  help: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8 8a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2v.5M10 14v.01',
  logout: 'M8 4H4.5v12H8M12 6.5L15.5 10 12 13.5M15.5 10H8',
  bell: 'M5.5 13.5V9a4.5 4.5 0 0 1 9 0v4.5l1.5 1.5h-12zM8.5 17h3',
  search: 'M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13.5 13.5l3.5 3.5',
  plus: 'M10 4v12M4 10h12',
  check: 'M4.5 10.5l3.5 3.5 7.5-8',
  x: 'M5 5l10 10M15 5L5 15',
  chevronR: 'M8 5l5 5-5 5',
  chevronL: 'M12 5l-5 5 5 5',
  chevronD: 'M5 8l5 5 5-5',
  chevronU: 'M5 12l5-5 5 5',
  more: 'M5 10h.01M10 10h.01M15 10h.01',
  upload: 'M10 13V4M6 7.5L10 3.5l4 4M4 13v3.5h12V13',
  download: 'M10 3.5v9M6 9l4 4 4-4M4 13.5V16.5h12v-3',
  file: 'M5 2.5h6.5L15 6v11.5H5zM11.5 2.5V6H15',
  copy: 'M7 7h9.5v9.5H7zM4 13V3.5h9.5',
  link: 'M8.5 11.5l3-3M7 9l-2 2a2.8 2.8 0 0 0 4 4l2-2M13 11l2-2a2.8 2.8 0 0 0-4-4l-2 2',
  clock: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6.5V10l2.5 1.5',
  calendar: 'M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3.5M13 3v3.5',
  pin: 'M10 17.5s5.5-5 5.5-9a5.5 5.5 0 0 0-11 0c0 4 5.5 9 5.5 9zM10 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  wifi: 'M3 8a10 10 0 0 1 14 0M5.5 10.8a6.5 6.5 0 0 1 9 0M8 13.5a3 3 0 0 1 4 0M10 16v.01',
  wifiOff: 'M3 3l14 14M5.5 10.8a6.5 6.5 0 0 1 3.5-1.7M8 13.5a3 3 0 0 1 4 0M10 16v.01M12.5 6.4A10 10 0 0 1 17 8',
  lock: 'M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 6 0V9',
  unlock: 'M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 5.7-1.3',
  flag: 'M5 17.5V3.5M5 4h9l-2 3.5 2 3.5H5',
  alert: 'M10 3.5l7.5 13h-15zM10 8.5v3.5M10 14.5v.01',
  info: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 9v4.5M10 6.5v.01',
  eye: 'M2.5 10s3-5.5 7.5-5.5S17.5 10 17.5 10s-3 5.5-7.5 5.5S2.5 10 2.5 10zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  eyeOff: 'M3 3l14 14M8 5a6.6 6.6 0 0 1 2-.5c4.5 0 7.5 5.5 7.5 5.5a13 13 0 0 1-2 2.6M5.3 6.6A13 13 0 0 0 2.5 10s3 5.5 7.5 5.5c1 0 1.9-.2 2.7-.6',
  edit: 'M4 16l2.5-.5L15 7l-2-2-8.5 8.5zM12 6l2 2',
  trash: 'M4 5.5h12M8 5.5V3.5h4v2M5.5 5.5l.8 11h7.4l.8-11',
  duplicate: 'M7 7h9.5v9.5H7zM4 13V3.5h9.5',
  drag: 'M7.5 5h.01M12.5 5h.01M7.5 10h.01M12.5 10h.01M7.5 15h.01M12.5 15h.01',
  send: 'M3.5 10l13-6-5 13-2.5-5.5z',
  message: 'M3.5 4.5h13v9h-7l-3.5 3v-3H3.5z',
  timer: 'M10 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM10 8v3.5M8 2.5h4M15 5.5l1-1',
  fullscreen: 'M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4',
  projector: 'M2.5 6h15v8h-15zM6 14v3M14 14v3M5.5 10h4',
  filter: 'M3.5 4.5h13l-5 6v5l-3 1.5v-6.5z',
  sort: 'M6 4v12M3 7l3-3 3 3M14 16V4M11 13l3 3 3-3',
  grid: 'M3.5 3.5h5.5v5.5H3.5zM11 3.5h5.5v5.5H11zM3.5 11h5.5v5.5H3.5zM11 11h5.5v5.5H11z',
  list: 'M7 5h9.5M7 10h9.5M7 15h9.5M3.5 5h.01M3.5 10h.01M3.5 15h.01',
  user: 'M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5',
  userPlus: 'M8 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 17c0-3.3 2.4-5.5 5.5-5.5 1.3 0 2.5.4 3.4 1M15 11v6M12 14h6',
  contacts: 'M4 3.5h12v13H4zM10 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 14c.5-1.5 1.6-2.3 3-2.3s2.5.8 3 2.3',
  map: 'M3 5l4.5-1.5 5 2L17 4v11l-4.5 1.5-5-2L3 16zM7.5 3.5v11M12.5 5.5v11',
  target: 'M10 16.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM10 2v3M10 15v3M2 10h3M15 10h3',
  key: 'M7 13a3.5 3.5 0 1 1 2.5-6L17 7v3h-2v2h-2.5',
  refresh: 'M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3h-3',
  play: 'M6.5 4.5v11l9-5.5z',
  stop: 'M5 5h10v10H5z',
  map2: 'M10 17.5s5.5-5 5.5-9a5.5 5.5 0 0 0-11 0c0 4 5.5 9 5.5 9z',
  sidebar: 'M3.5 4h13v12h-13zM8 4v12',
  menu: 'M3.5 6h13M3.5 10h13M3.5 14h13',
  layers: 'M10 3l7 4-7 4-7-4zM3 11l7 4 7-4',
  monitor: 'M3 4.5h14v9H3zM7.5 16.5h5M10 13.5v3',
  chrome: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 7.5h6.5M7.8 11.3L4.5 5.6M12.2 11.3L9 16.9',
  volume: 'M3.5 7.5h3l4-3.5v12l-4-3.5h-3zM13.5 7a4 4 0 0 1 0 6',
  map3: 'M3 5l4.5-1.5 5 2L17 4v11l-4.5 1.5-5-2L3 16z',
  compare: 'M3.5 4h5.5v12H3.5zM11 4h5.5v12H11z',
  archive: 'M3 4h14v3.5H3zM4.5 7.5V16h11V7.5M8 10.5h4',
  inbox: 'M3 11l2-6.5h10l2 6.5v5H3zM3 11h4.5l1 2h3l1-2H17',
  sun: 'M10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18',
  moon: 'M16.5 12.3A6.75 6.75 0 0 1 7.7 3.5a6.75 6.75 0 1 0 8.8 8.8z',
  hash: 'M7.5 3l-1 14M13.5 3l-1 14M3.5 7.5h13M3 12.5h13',
} satisfies Record<string, string>

export type IconName = keyof typeof paths
export const iconNames = Object.keys(paths) as IconName[]

type IconProps = {
  name: IconName
  size?: number
  className?: string
  /** Give a label only when the icon carries meaning on its own (no text next to it). */
  label?: string
}

/**
 * Decorative by default: aria-hidden, so screen readers skip it and read the text beside it.
 * With `label`, it becomes an image with an accessible name.
 */
export function Icon({ name, size = 18, className = '', label }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="square"
      strokeLinejoin="round"
      className={'shrink-0 ' + className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={paths[name]} />
    </svg>
  )
}
