import { toast } from "sonner"

import { Icon } from "@/components/icons/icon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  LENGTH_UNIT_NAME,
  LENGTH_UNITS,
  type LengthUnit,
} from "@/data/length-unit"
import { signOut } from "@/data/session"
import { useSession } from "@/data/session-context"

import { useUnits } from "../units/length-unit-store"
import { AccountButton } from "./account-button"
import { PersonAvatar } from "./person-avatar"

const LOCAL_NAME = "Local developer"

/** The invented person the sample is shown as. Nobody signs in to the sample. */
const SAMPLE_NAME = "Sample person"

/** A GitHub account's picture, by its login. */
const pictureOf = (login: string) =>
  `https://github.com/${encodeURIComponent(login)}.png?size=64`

/** Signs out, or says it could not: the person is still signed in then. */
async function signOutOrSay() {
  if (!(await signOut()))
    toast("Could not sign out: Studio's sign-in did not answer. Try again.")
}

/** The name and one line under it, at the top of the menu. */
function Who({
  name,
  line,
  picture,
}: {
  name: string
  line: string
  picture?: string
}) {
  return (
    <div className="flex items-center gap-2.5 p-2">
      <PersonAvatar name={name} picture={picture} size="default" />
      <div className="min-w-0">
        <p className="truncate type-label-strong text-strong-foreground">
          {name}
        </p>
        <p className="type-label text-muted-foreground">{line}</p>
      </div>
    </div>
  )
}

/**
 * The unit lengths are said in, as a choice of the menu: miles or
 * kilometres, kept in this browser. Choosing leaves the menu open, so the
 * screen behind it is seen to follow.
 */
function LengthUnitChoice() {
  const unit = useUnits((s) => s.lengthUnit)
  const setUnit = useUnits((s) => s.setLengthUnit)
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Lengths in</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={unit}
        onValueChange={(chosen: LengthUnit) => setUnit(chosen)}
      >
        {LENGTH_UNITS.map((each) => (
          <DropdownMenuRadioItem key={each} value={each} closeOnClick={false}>
            {LENGTH_UNIT_NAME[each]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  )
}

/**
 * Who is using Studio, at the end of the top bar before Help (Figma TopBar
 * `4:97`, Avatar `4:73`), their units and the way out. Signed in: the
 * person's picture or initials; the menu names them and their GitHub login,
 * and offers the unit lengths are said in and Sign out. Locally: Local
 * developer, with the units and nothing to sign out of. On the sample: an
 * invented person, a line saying it is the sample and there is no sign-in,
 * and the units. With no session above, nothing.
 */
export function AccountMenu({
  onSignOut = () => void signOutOrSay(),
}: {
  /** What Sign out does: ends the session at the gate. Tests pass a spy. */
  onSignOut?: () => void
}) {
  const session = useSession()
  if (session?.kind === "signed-in") {
    const picture = pictureOf(session.login)
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<AccountButton name={session.name} picture={picture} />}
        />
        <DropdownMenuContent align="end" sideOffset={6} className="w-60">
          <Who
            name={session.name}
            line={`@${session.login}`}
            picture={picture}
          />
          <DropdownMenuSeparator />
          <LengthUnitChoice />
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onSignOut}>
            <Icon name="sign-out" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }
  if (session?.kind !== "local" && session?.kind !== "sample") return null
  const local = session.kind === "local"
  const name = local ? LOCAL_NAME : SAMPLE_NAME
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<AccountButton name={name} />} />
      <DropdownMenuContent align="end" sideOffset={6} className="w-60">
        <Who
          name={name}
          line={
            local
              ? "No sign-in on this machine"
              : "This is the invented sample. There is no sign-in."
          }
        />
        <DropdownMenuSeparator />
        <LengthUnitChoice />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
