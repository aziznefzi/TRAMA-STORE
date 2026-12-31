import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined'
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined'
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined'
import EastOutlinedIcon from '@mui/icons-material/EastOutlined'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined'
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined'
import KeyboardArrowDownOutlinedIcon from '@mui/icons-material/KeyboardArrowDownOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined'
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined'
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined'
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined'
import MoreHorizOutlinedIcon from '@mui/icons-material/MoreHorizOutlined'
import NorthEastOutlinedIcon from '@mui/icons-material/NorthEastOutlined'
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined'
import PeopleOutlineOutlinedIcon from '@mui/icons-material/PeopleOutlineOutlined'
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined'
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined'
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined'
import RemoveOutlinedIcon from '@mui/icons-material/RemoveOutlined'
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined'
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined'
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined'
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined'
import StarOutlinedIcon from '@mui/icons-material/StarOutlined'
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined'
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined'
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined'
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined'

const ICON_MAP = {
  search: SearchOutlinedIcon,
  sun: LightModeOutlinedIcon,
  moon: DarkModeOutlinedIcon,
  user: PersonOutlineOutlinedIcon,
  bag: ShoppingBagOutlinedIcon,
  arrow: EastOutlinedIcon,
  diagonal: NorthEastOutlinedIcon,
  down: KeyboardArrowDownOutlinedIcon,
  sliders: TuneOutlinedIcon,
  close: CloseOutlinedIcon,
  plus: AddOutlinedIcon,
  minus: RemoveOutlinedIcon,
  grid: GridViewOutlinedIcon,
  box: Inventory2OutlinedIcon,
  people: PeopleOutlineOutlinedIcon,
  tag: LocalOfferOutlinedIcon,
  clock: ScheduleOutlinedIcon,
  settings: SettingsOutlinedIcon,
  menu: MenuOutlinedIcon,
  bell: NotificationsNoneOutlinedIcon,
  more: MoreHorizOutlinedIcon,
  check: CheckOutlinedIcon,
  lock: LockOutlinedIcon,
  logout: LogoutOutlinedIcon,
  refresh: RefreshOutlinedIcon,
  shield: ShieldOutlinedIcon,
  chart: TrendingUpOutlinedIcon,
  trash: DeleteOutlineOutlinedIcon,
  edit: EditOutlinedIcon,
  upload: UploadFileOutlinedIcon,
  link: LinkOutlinedIcon,
  star: StarOutlinedIcon,
  starOutline: StarBorderOutlinedIcon,
  arrowLeft: ArrowBackOutlinedIcon,
  arrowRight: ArrowForwardOutlinedIcon,
  mail: MailOutlineOutlinedIcon,
  phone: PhoneOutlinedIcon,
  support: SupportAgentOutlinedIcon,
  copy: ContentCopyOutlinedIcon,
}

export default function AppIcon({ name, size = 20, className = '' }) {
  const IconComponent = ICON_MAP[name]
  if (!IconComponent) return null

  return (
    <IconComponent
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      sx={{ fontSize: size }}
    />
  )
}
