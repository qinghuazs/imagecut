import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import GridModePage from './pages/GridMode';
import SmartModePage from './pages/SmartMode';

function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<GridModePage />} />
          <Route path="/smart" element={<SmartModePage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
