import DeveloperDashboard from './DeveloperDashboard.jsx';
import ManagerDashboard from './ManagerDashboard.jsx';

// Managers and developers get different dashboards: triage and workload for
// managers, a personal work queue for developers. The API enforces the same
// split, so this is presentation only.
export default function Dashboard(props) {
  return props.user.role === 'manager' ? (
    <ManagerDashboard {...props} />
  ) : (
    <DeveloperDashboard {...props} />
  );
}
