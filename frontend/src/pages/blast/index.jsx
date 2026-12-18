import { useNavigate } from 'react-router-dom';
import AnimatedPage from '../../components/common/AnimatedPage';
import BlastTool from '../../components/tools/BlastTool';

export default function Blast() {
  const navigate = useNavigate();

  return (
    <AnimatedPage className="min-h-screen bg-gradient-to-br from-green-50 to-white pt-32 pb-20">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12">
        <BlastTool
          onSelectGene={(gene) => navigate(`/tra-cuu-gen?q=${encodeURIComponent(gene.uid)}`)}
          onSendToPrimer={(sequence) => navigate('/thiet-ke-moi', { state: { sequence } })}
        />
      </div>
    </AnimatedPage>
  );
}
