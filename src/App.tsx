import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import GridModePage from './pages/GridMode';
import SmartModePage from './pages/SmartMode';
import FFTModePage from './pages/FFTMode';
import PSOModePage from './pages/PSOMode';

function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<GridModePage />} />
          <Route path="/smart" element={<SmartModePage />} />
          <Route path="/fft" element={<FFTModePage />} />
          <Route path="/pso" element={<PSOModePage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
