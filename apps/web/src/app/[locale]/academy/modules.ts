import {
  FileText,
  Linkedin,
  MessageSquare,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'

export type AcademyDifficulty = 'beginner' | 'intermediate' | 'advanced'

export interface AcademyModuleMeta {
  /** URL slug */
  id: string
  /** Key under `academy.modules` in the message files */
  key: string
  icon: LucideIcon
  color: string
  minutes: number
  difficulty: AcademyDifficulty
  /** Keys under `academy.modules.<key>.topics` */
  topics: string[]
}

export const ACADEMY_MODULES: AcademyModuleMeta[] = [
  {
    id: 'cv-basics',
    key: 'cvBasics',
    icon: FileText,
    color: 'bg-blue-500',
    minutes: 15,
    difficulty: 'beginner',
    topics: ['structure', 'keywords', 'formatting', 'mistakes'],
  },
  {
    id: 'cover-letter',
    key: 'coverLetter',
    icon: MessageSquare,
    color: 'bg-green-500',
    minutes: 12,
    difficulty: 'beginner',
    topics: ['personalization', 'storytelling', 'structure', 'callToAction'],
  },
  {
    id: 'job-search',
    key: 'jobSearch',
    icon: Search,
    color: 'bg-purple-500',
    minutes: 18,
    difficulty: 'beginner',
    topics: ['jobPortals', 'networking', 'directOutreach', 'companyTracking'],
  },
  {
    id: 'linkedin',
    key: 'linkedin',
    icon: Linkedin,
    color: 'bg-sky-500',
    minutes: 20,
    difficulty: 'intermediate',
    topics: ['headline', 'recommendations', 'content', 'networking'],
  },
  {
    id: 'interview-prep',
    key: 'interviewPrep',
    icon: Target,
    color: 'bg-orange-500',
    minutes: 25,
    difficulty: 'intermediate',
    topics: ['research', 'questions', 'star', 'bodyLanguage'],
  },
  {
    id: 'salary-negotiation',
    key: 'salaryNegotiation',
    icon: TrendingUp,
    color: 'bg-emerald-500',
    minutes: 15,
    difficulty: 'advanced',
    topics: ['research', 'timing', 'arguments', 'benefits'],
  },
  {
    id: 'personal-brand',
    key: 'personalBrand',
    icon: Sparkles,
    color: 'bg-pink-500',
    minutes: 22,
    difficulty: 'advanced',
    topics: ['online', 'portfolio', 'thoughtLeadership', 'consistency'],
  },
  {
    id: 'career-change',
    key: 'careerChange',
    icon: Target,
    color: 'bg-amber-500',
    minutes: 30,
    difficulty: 'advanced',
    topics: ['selfAssessment', 'transferable', 'reskilling', 'networking'],
  },
]

export function findAcademyModule(id: string): AcademyModuleMeta | undefined {
  return ACADEMY_MODULES.find((m) => m.id === id)
}
