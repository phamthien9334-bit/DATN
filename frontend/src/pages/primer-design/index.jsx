import { useLocation } from 'react-router-dom';
import AnimatedPage from '../../components/common/AnimatedPage';
import PrimerTool from '../../components/tools/PrimerTool';

export default function PrimerDesign() {
  const { state } = useLocation();

  return (
    <AnimatedPage className="min-h-screen bg-gradient-to-br from-green-50 to-white pt-32 pb-20">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12">
        <PrimerTool initialSequence={state?.sequence || ''} />
      </div>
    </AnimatedPage>
  );
}
