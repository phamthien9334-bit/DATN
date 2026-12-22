import { useState, useEffect, useCallback } from 'react';

// ========================
// My Workspace (localStorage)
// ========================
export default function useWorkspace() {
  const [workspace, setWorkspace] = useState(() => {
    try {
      const saved = localStorage.getItem('cassavaWorkspace');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  useEffect(() => {
    localStorage.setItem('cassavaWorkspace', JSON.stringify(workspace));
  }, [workspace]);

  const addGene = useCallback((gene) => {
    setWorkspace(prev => {
      if (prev.some(g => g.uid === gene.uid)) return prev;
      return [...prev, { uid: gene.uid, name: gene.name, description: gene.description, organism: gene.organism, chromosome: gene.chromosome }];
    });
  }, []);

  const removeGene = useCallback((uid) => {
    setWorkspace(prev => prev.filter(g => g.uid !== uid));
  }, []);

  const isInWorkspace = useCallback((uid) => {
    return workspace.some(g => g.uid === uid);
  }, [workspace]);

  const clearWorkspace = useCallback(() => setWorkspace([]), []);

  return { workspace, addGene, removeGene, isInWorkspace, clearWorkspace };
}
