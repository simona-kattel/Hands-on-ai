import AdminPage from './admin'

export default function SuperAdminPage(): JSX.Element {
  return <AdminPage requiredRole="SUPER_ADMIN" />
}
