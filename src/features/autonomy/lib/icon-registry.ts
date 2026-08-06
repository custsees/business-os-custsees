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
  // Family catalog set (autonomy-family-mode PRP 02 starting set + PRP 03
  // additions once catalog.family.json was authored against it).
  Home, Utensils, ShoppingCart, Baby, Dog, HeartPulse, Pill, Stethoscope,
  GraduationCap, Car, Plane, Luggage, Wrench, Trash2, Shirt, Bed, Lightbulb,
  Thermometer, PiggyBank, KeyRound,
  Apple, Backpack, BookOpen, CalendarDays, ClipboardCheck, Gift, HardDrive,
  Package, PawPrint, ScrollText, Smartphone, Snowflake, Syringe,
  // Software Development department set (software-dev-department epic).
  Code2, GitBranch, GitPullRequest, Bug, TestTube2, Boxes, Cloud,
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
  Home, Utensils, ShoppingCart, Baby, Dog, HeartPulse, Pill, Stethoscope,
  GraduationCap, Car, Plane, Luggage, Wrench, Trash2, Shirt, Bed, Lightbulb,
  Thermometer, PiggyBank, KeyRound,
  Apple, Backpack, BookOpen, CalendarDays, ClipboardCheck, Gift, HardDrive,
  Package, PawPrint, ScrollText, Smartphone, Snowflake, Syringe,
  Code2, GitBranch, GitPullRequest, Bug, TestTube2, Boxes, Cloud,
}

export function getJobIcon(name: string): LucideIcon {
  return REGISTRY[name] ?? Circle
}
