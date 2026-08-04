import {
  AlertTriangle, ArrowRightCircle, BadgeCheck, BadgeDollarSign, BarChart3, BookUser,
  Building2, CalendarClock, Captions, CircleDollarSign, ClipboardList, Database,
  DollarSign, FileBarChart, FileEdit, FileScan, FileSearch, FileText, FlaskConical,
  Gauge, Globe, Globe2, Handshake, Heart, HelpCircle, Image, Inbox, LayoutDashboard,
  LayoutTemplate, ListChecks, Magnet, Mail, Megaphone, MessageCircle, MessageSquare,
  PenLine, Phone, Plug, Presentation, Radar, Receipt, RefreshCw, Repeat, Rocket,
  RotateCw, Scale, Search, Send, Settings2, Share2, ShieldCheck, ShieldQuestion,
  Sparkles, Target, TrendingDown, TrendingUp, UploadCloud, UserPlus, UserSearch,
  Users, Users2, Video, Wallet, Waypoints, Workflow, Zap, Circle,
  type LucideIcon,
} from 'lucide-react'

/**
 * Static registry of exactly the icon names catalog.json references (PRP 05
 * / PRP 02 addendum) — explicit named imports so bundlers can tree-shake the
 * ~1500 unused lucide-react icons instead of pulling in the whole library
 * behind a dynamic namespace lookup.
 */
const REGISTRY: Record<string, LucideIcon> = {
  AlertTriangle, ArrowRightCircle, BadgeCheck, BadgeDollarSign, BarChart3, BookUser,
  Building2, CalendarClock, Captions, CircleDollarSign, ClipboardList, Database,
  DollarSign, FileBarChart, FileEdit, FileScan, FileSearch, FileText, FlaskConical,
  Gauge, Globe, Globe2, Handshake, Heart, HelpCircle, Image, Inbox, LayoutDashboard,
  LayoutTemplate, ListChecks, Magnet, Mail, Megaphone, MessageCircle, MessageSquare,
  PenLine, Phone, Plug, Presentation, Radar, Receipt, RefreshCw, Repeat, Rocket,
  RotateCw, Scale, Search, Send, Settings2, Share2, ShieldCheck, ShieldQuestion,
  Sparkles, Target, TrendingDown, TrendingUp, UploadCloud, UserPlus, UserSearch,
  Users, Users2, Video, Wallet, Waypoints, Workflow, Zap,
}

export function getJobIcon(name: string): LucideIcon {
  return REGISTRY[name] ?? Circle
}
