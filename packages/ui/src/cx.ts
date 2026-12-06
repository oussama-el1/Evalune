/** Joins class names and drops falsy ones: cx('a', isOn && 'b') → 'a b' or 'a'. */
export const cx = (...classes: (string | false | undefined | null)[]) => classes.filter(Boolean).join(' ')
