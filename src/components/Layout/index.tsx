import { Link, useLocation } from 'react-router-dom';
import { Menu, Button, Dropdown, Tooltip } from 'antd';
import { ScissorOutlined, ScanOutlined, LineChartOutlined, AimOutlined, GlobalOutlined, SunOutlined, MoonOutlined } from '@ant-design/icons';
import { useI18n, type Locale } from '../../i18n';
import { useTheme } from '../../theme';

export default function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { locale, setLocale, t } = useI18n();
  const { isDark, toggleTheme } = useTheme();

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
    <div className={`min-h-screen transition-colors duration-200 ${isDark ? 'bg-gray-900' : 'bg-gray-100'}`}>
      {/* Top Navigation */}
      <div className={`shadow-sm sticky top-0 z-50 transition-colors duration-200 ${isDark ? 'bg-gray-800' : 'bg-white'}`}>
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center h-14">
            <div className="flex items-center gap-2 mr-8">
              <ScissorOutlined className="text-xl text-blue-500" />
              <span className={`font-bold text-lg ${isDark ? 'text-gray-100' : 'text-gray-800'}`}>ImageCut</span>
            </div>
            <Menu
              mode="horizontal"
              selectedKeys={[location.pathname]}
              items={menuItems}
              className="flex-1 border-none"
              style={{ background: 'transparent' }}
            />
            <div className="flex items-center gap-1">
              {/* Theme Toggle */}
              <Tooltip title={isDark ? t.nav.lightMode : t.nav.darkMode}>
                <Button
                  type="text"
                  icon={isDark ? <SunOutlined /> : <MoonOutlined />}
                  onClick={toggleTheme}
                  className={isDark ? 'text-gray-300 hover:text-white' : ''}
                />
              </Tooltip>
              {/* Language Dropdown */}
              <Dropdown
                menu={{
                  items: languageItems,
                  selectedKeys: [locale],
                  onClick: ({ key }) => setLocale(key as Locale),
                }}
                placement="bottomRight"
              >
                <Button type="text" icon={<GlobalOutlined />} className={isDark ? 'text-gray-300 hover:text-white' : ''}>
                  {locale === 'zh' ? '中文' : 'EN'}
                </Button>
              </Dropdown>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main>{children}</main>
    </div>
  );
}
