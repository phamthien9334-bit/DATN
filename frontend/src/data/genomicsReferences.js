// Curated scientific references on cassava genomics, in the same four groups
// as the rice reference list. Every DOI and link was checked against its
// publisher or repository record. `free` marks an open full-text copy.
const doi = (id) => `https://doi.org/${id}`;

export const GENOMICS_REFERENCES = [
  {
    id: "reference",
    items: [
      {
        title: "Ensembl Plants: Manihot esculenta assembly and gene annotation",
        source: "Ensembl Plants",
        url: "https://plants.ensembl.org/Manihot_esculenta/Info/Annotation/",
        note: {
          vi: "Trang tra cứu bộ gen tham chiếu AM560-2. Bộ gen v8.1 có 32.447 locus mã hoá protein, do DOE-JGI chú giải.",
          en: "Browser page for the AM560-2 reference genome. The v8.1 gene set has 32,447 protein-coding loci annotated by DOE-JGI.",
        },
      },
      {
        title: "Sequencing wild and cultivated cassava and related species reveals extensive interspecific hybridization and genetic diversity",
        source: "Bredeson et al. 2016, Nature Biotechnology",
        url: doi("10.1038/nbt.3535"),
        note: {
          vi: "Bộ gen tham chiếu cấp nhiễm sắc thể của dòng thuần AM560-2. Bài còn cho thấy sắn có lai giữa các loài và có nhân đôi toàn bộ hệ gen chung với cao su.",
          en: "Chromosome-scale reference of the inbred line AM560-2. It also shows interspecific hybridization and a whole-genome duplication shared with rubber.",
        },
      },
      {
        title: "Cassava genome from a wild ancestor to cultivated varieties",
        source: "Wang et al. 2014, Nature Communications",
        url: doi("10.1038/ncomms6110"),
        free: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4214410",
        note: {
          vi: "Giải trình tự dòng hoang W14 và giống trồng KU50. Các gen quang hợp và tích luỹ tinh bột chịu chọn lọc dương ở giống trồng.",
          en: "Sequences the wild line W14 and the cultivated variety KU50. Genes for photosynthesis and starch accumulation show positive selection in the cultivated variety.",
        },
      },
      {
        title: "The cassava genome: current progress, future directions",
        source: "Prochnik et al. 2012, Tropical Plant Biology",
        url: doi("10.1007/s12042-011-9088-z"),
        note: {
          vi: "Bản phác thảo bộ gen đầu tiên, phủ 96% vùng chứa gen mã hoá protein và dự đoán 30.666 gen.",
          en: "The first draft genome. It covers 96% of the protein-coding gene space and predicts 30,666 genes.",
        },
      },
      {
        title: "Current status and impending progress for cassava structural genomics",
        source: "Plant Molecular Biology 2021",
        url: doi("10.1007/s11103-020-01104-w"),
        free: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9162999",
        note: {
          vi: "Bài tổng quan về các phiên bản bộ gen tham chiếu AM560-2 và hướng phát triển tiếp theo.",
          en: "Review of the releases of the AM560-2 reference genome and where the work goes next.",
        },
      },
    ],
  },
  {
    id: "population",
    items: [
      {
        title: "Cassava haplotype map highlights fixation of deleterious mutations during clonal propagation",
        source: "Ramu et al. 2017, Nature Genetics",
        url: doi("10.1038/ng.3845"),
        note: {
          vi: "Bản đồ haplotype từ 241 mẫu giống với hơn 28 triệu biến dị. Có 150 đột biến có hại đã cố định mà lai tạo thông thường không loại bỏ được.",
          en: "Haplotype map from 241 accessions with more than 28 million variants. It finds 150 fixed deleterious mutations that ordinary breeding cannot remove.",
        },
      },
      {
        title: "A global overview of cassava genetic diversity",
        source: "Ferguson et al. 2019, PLOS ONE",
        url: doi("10.1371/journal.pone.0224763"),
        free: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6834265",
        note: {
          vi: "Đánh giá đa dạng di truyền của sắn trên quy mô toàn cầu bằng chỉ thị SNP, dùng mẫu giống của CIAT và IITA.",
          en: "Global assessment of cassava genetic diversity with SNP markers, using accessions from CIAT and IITA.",
        },
      },
    ],
  },
  {
    id: "collection",
    items: [
      {
        title: "Cassava core collection",
        source: "Genesys",
        url: "https://www.genesys-pgr.org/subsets/0adb72a4-59f0-4b14-ab7c-793824101644",
        note: {
          vi: "Danh mục tập đoàn lõi của CIAT, khoảng 630 mẫu giống chọn từ hơn 5.000 mẫu của ngân hàng gen.",
          en: "Catalogue of the CIAT core collection, about 630 accessions chosen from more than 5,000 in the genebank.",
        },
      },
      {
        title: "Definition of a core collection of cassava",
        source: "CGIAR",
        url: "https://gender.cgiar.org/publications/definition-core-collection-cassava",
        note: {
          vi: "Bài mô tả phương pháp chọn tập đoàn lõi của sắn.",
          en: "The paper that describes how the cassava core collection was chosen.",
        },
      },
      {
        title: "Adding value to cassava genetic resources conserved at CIAT, part I: a review of fifty years",
        source: "Alliance Bioversity and CIAT",
        url: "https://alliancebioversityciat.org/publications-data/adding-value-cassava-genetic-resources-conserved-ciat-part-i-review-fifty-years",
        note: {
          vi: "Tổng quan 50 năm bảo tồn nguồn gen sắn tại CIAT.",
          en: "Review of fifty years of cassava genetic resource conservation at CIAT.",
        },
      },
      {
        title: "DNA fingerprinting reveals varietal composition of Vietnamese cassava germplasm from farmers' field and genebank collections",
        source: "Ocampo et al. 2021, Plant Molecular Biology",
        url: doi("10.1007/s11103-021-01124-0"),
        free: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9162981",
        note: {
          vi: "Phân tích 1.570 dòng sắn ở Việt Nam, xác định 85 nhóm di truyền. Giống KM94 chiếm 38% số mẫu khảo sát.",
          en: "Analysis of 1,570 cassava clones in Vietnam that finds 85 genetic groups. The variety KM94 makes up 38% of the sampled farms.",
        },
      },
    ],
  },
  {
    id: "gwas",
    items: [
      {
        title: "Genome-wide association and prediction reveals genetic architecture of cassava mosaic disease resistance and prospects for rapid genetic improvement",
        source: "Wolfe et al. 2016, The Plant Genome",
        url: doi("10.3835/plantgenome2015.11.0118"),
        note: {
          vi: "GWAS đầu tiên trên sắn, dùng tới 6.128 dòng và 42.113 SNP. Một vùng trên nhiễm sắc thể 8 giải thích 30 đến 66% tính kháng bệnh khảm lá.",
          en: "The first cassava GWAS, with up to 6,128 lines and 42,113 SNPs. One region on chromosome 8 explains 30 to 66% of mosaic disease resistance.",
        },
      },
      {
        title: "High resolution mapping of resistance to cassava mosaic geminiviruses in cassava using genotyping-by-sequencing and its implications for breeding",
        source: "Rabbi et al. 2014, Virus Research",
        url: doi("10.1016/j.virusres.2013.12.028"),
        note: {
          vi: "Lập bản đồ gen kháng bệnh khảm lá trên quần thể 180 cá thể. Chỉ có một locus hiệu quả lớn, giải thích 74% biến thiên.",
          en: "Maps resistance to mosaic disease in a population of 180 individuals. A single large-effect locus explains 74% of the variation.",
        },
      },
      {
        title: "Mutations in DNA polymerase δ subunit 1 co-segregate with CMD2-type resistance to Cassava Mosaic Geminiviruses",
        source: "Lim et al. 2022, Nature Communications",
        url: doi("10.1038/s41467-022-31414-0"),
        free: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9262879",
        note: {
          vi: "Thu hẹp locus kháng CMD2 xuống 190 kb và xác định gen ứng viên MePOLD1.",
          en: "Narrows the CMD2 resistance locus to 190 kb and identifies the candidate gene MePOLD1.",
        },
      },
    ],
  },
];
