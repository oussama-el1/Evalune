import { cx } from '@evalune/ui'
import amina from './people/amina.webp'
import leo from './people/leo.webp'
import nadia from './people/nadia.webp'
import omar from './people/omar.webp'
import sami from './people/sami.webp'
import yanis from './people/yanis.webp'

/* The sample people on the welcome page. The photos are from Unsplash (people/CREDITS.md); the names are made up. */

export const people = {
  amina: { name: 'Amina Belkadi', short: 'Amina B.', role: 'Student, Networks 2', photo: amina },
  nadia: { name: 'Nadia Rahmani', short: 'Nadia R.', role: 'Networks teacher', photo: nadia },
  yanis: { name: 'Yanis Karim', short: 'Yanis K.', role: 'Student', photo: yanis },
  leo: { name: 'Léo Nguyen', short: 'Léo N.', role: 'Student', photo: leo },
  omar: { name: 'Omar Tahiri', short: 'Omar T.', role: 'Student', photo: omar },
  sami: { name: 'Sami Haddad', short: 'Sami H.', role: 'Student', photo: sami },
}

export type PersonKey = keyof typeof people

/** A round photo. The person's name is always written next to it, so the image itself is decorative. */
export function Avatar({ person, size = 32, className }: { person: PersonKey; size?: number; className?: string }) {
  return (
    <img
      src={people[person].photo}
      alt=""
      width={size}
      height={size}
      decoding="async"
      className={cx('shrink-0 rounded-full object-cover ring-2 ring-surface', className)}
      style={{ width: size, height: size }}
    />
  )
}

/** Overlapping photos, as in "24 students invited". */
export function AvatarStack({ persons, extra, size = 26 }: { persons: PersonKey[]; extra?: number; size?: number }) {
  return (
    <span className="flex items-center">
      {persons.map((person, index) => (
        <Avatar key={person} person={person} size={size} className={index > 0 ? '-ml-2' : undefined} />
      ))}
      {extra ? (
        <span
          className="-ml-2 flex items-center justify-center rounded-full bg-[#EEF1EF] px-1.5 font-mono text-[10px] text-ink-2 ring-2 ring-surface"
          style={{ minWidth: size, height: size }}
        >
          +{extra}
        </span>
      ) : null}
    </span>
  )
}
