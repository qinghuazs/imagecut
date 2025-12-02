import { Link, useLocation } from 'react-router-dom';
import { Menu, Button, Dropdown } from 'antd';
import { ScissorOutlined, ScanOutlined, LineChartOutlined, AimOutlined, GlobalOutlined } from '@ant-design/icons';
import { useI18n, type Locale } from '../../i18n';

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { locale, setLocale, t } = useI18n();

  const menuItems = [
    {
      key: '/',
      icon: <ScissorOutlined />,
      label: <Link to="/">{t.nav.gridMode}</Link>,
    },
    {
      key: '/smart',
      icon: <ScanOutlined />,
      label: <Link to="/smart">{t.nav.smartDetection}</Link>,
    },
    {
      key: '/fft',
      icon: <LineChartOutlined />,
      label: <Link to="/fft">{t.nav.fftMode}</Link>,
    },
    {
      key: '/pso',
      icon: <AimOutlined />,
      label: <Link to="/pso">{t.nav.psoMode}</Link>,
    },
  ];

  const languageItems = [
    { key: 'en', label: 'English' },
    { key: 'zh', label: '中文' },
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
            <Dropdown
              menu={{
                items: languageItems,
                selectedKeys: [locale],
                onClick: ({ key }) => setLocale(key as Locale),
              }}
              placement="bottomRight"
            >
              <Button type="text" icon={<GlobalOutlined />}>
                {locale === 'zh' ? '中文' : 'EN'}
              </Button>
            </Dropdown>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main>{children}</main>
    </div>
  );
}
