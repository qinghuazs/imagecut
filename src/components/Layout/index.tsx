import { Link, useLocation } from 'react-router-dom';
import { Menu } from 'antd';
import { ScissorOutlined, ScanOutlined, LineChartOutlined, AimOutlined } from '@ant-design/icons';

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  const menuItems = [
    {
      key: '/',
      icon: <ScissorOutlined />,
      label: <Link to="/">Grid Mode</Link>,
    },
    {
      key: '/smart',
      icon: <ScanOutlined />,
      label: <Link to="/smart">Smart Detection</Link>,
    },
    {
      key: '/fft',
      icon: <LineChartOutlined />,
      label: <Link to="/fft">FFT Mode</Link>,
    },
    {
      key: '/pso',
      icon: <AimOutlined />,
      label: <Link to="/pso">PSO Mode</Link>,
    },
  ];

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Top Navigation */}
      <div className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center h-14">
            <div className="flex items-center gap-2 mr-8">
              <ScissorOutlined className="text-xl text-blue-500" />
              <span className="font-bold text-lg text-gray-800">ImageCut</span>
            </div>
            <Menu
              mode="horizontal"
              selectedKeys={[location.pathname]}
              items={menuItems}
              className="flex-1 border-none"
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main>{children}</main>
    </div>
  );
}
