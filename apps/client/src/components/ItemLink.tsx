import { useEffect, type AnchorHTMLAttributes } from 'react'
import { itemId, refreshWowheadLinks, wowheadData } from '../wowhead.ts'

type IconSize = 'tiny' | 'small' | 'medium' | 'large'
type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { name: string; icon?: IconSize }

// A Wowhead link: hover shows the in-game tooltip, and Wowhead adds the icon and quality color.
const WowheadLink = ({ path, data, name, icon, ...props }: LinkProps & { path: string; data: string }) => {
  useEffect(refreshWowheadLinks)
  return (
    <a
      href={`https://www.wowhead.com/${path}`}
      data-wowhead={data}
      data-wh-icon-size={icon}
      target="_blank"
      rel="noreferrer"
      className="hover:underline"
      {...props}
    >
      {name}
    </a>
  )
}

type ItemProps = LinkProps & {
  item: string // simc item string, e.g. ",id=1,bonus_id=2" or ",id=1,ilevel=311"
  pieces?: number[] // equipped item ids, for set bonuses
  rename?: boolean // let Wowhead replace the text with the item's real name
}

export const ItemLink = ({ item, pieces, rename, ...props }: ItemProps) => (
  <WowheadLink
    path={`item=${itemId(item)}`}
    data={wowheadData(item, pieces)}
    data-wh-rename-link={rename ? 'true' : undefined}
    {...props}
  />
)

// Without a spell id (auto attacks) the name shows as plain text.
export const SpellLink = ({ spellId, ...props }: LinkProps & { spellId?: number }) =>
  spellId ? <WowheadLink path={`spell=${spellId}`} data={`spell=${spellId}`} {...props} /> : <span>{props.name}</span>
