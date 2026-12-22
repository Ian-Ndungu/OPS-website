import { Link, useLocation } from 'react-router-dom'

export function MemberLoginLink({ children = 'Member login', className = 'btn-primary' }) {
  const { pathname, search, hash } = useLocation()
  return <Link className={className} to="/login" state={{ returnTo: pathname + search + hash }}>{children}</Link>
}

export default function MemberAccess({ children }) {
  return <div className="card space-y-4">
    <p className="text-ops-mute">{children}</p>
    <div className="flex flex-wrap gap-3"><MemberLoginLink /><Link to="/join-clan" className="btn-ghost">Join clan</Link></div>
  </div>
}
