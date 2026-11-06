/** Avatar: Displays user initials with brand-consistent background */
export function Avatar({ name, size = 22 }: { name: string; size?: number })
{
    let fullName : string | Array<string> = name.includes(' ') ? name.split(' ') : name;
    let first , last;
    if (fullName instanceof Array)
        {
          first = fullName[0].charAt(0);
          last = fullName[1].charAt(0);
          fullName = first + last;
        }
        else
          fullName = fullName.charAt(0);

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--evergreen-100)] font-medium text-[var(--evergreen)]"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {
        fullName
      }
    </span>
  )
}
