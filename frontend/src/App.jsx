import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  Bar, BarChart
} from 'recharts';

const API_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const api = axios.create({ baseURL: API_URL, timeout: 90000 });

const NAV = [
  { id: 'dashboard', label: 'Visão geral', icon: '▦' },
  { id: 'doencas', label: 'Doenças', icon: '⌕' },
  { id: 'consultas', label: 'Consultar dados', icon: '↗' },
  { id: 'historico', label: 'Histórico', icon: '◷' },
  { id: 'indicadores', label: 'Indicadores', icon: '▥' },
  { id: 'mapas', label: 'Mapas', icon: '⌖' },
  { id: 'sobre', label: 'Sobre o projeto', icon: 'ⓘ' }
];

const UF_OPTIONS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

function extractRows(value, depth = 0) {
  if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object' && !Array.isArray(item));
  if (!value || typeof value !== 'object' || depth > 5) return [];
  for (const child of Object.values(value)) {
    const rows = extractRows(child, depth + 1);
    if (rows.length) return rows;
  }
  return [];
}

function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function allowedLocationFilter(slug) {
  if (slug === 'dengue' || slug === 'zika' || slug === 'chikungunya') return 'id_municip';
  if (slug === 'hanseniase' || slug === 'leptospirose' || slug === 'doenca-de-chagas') return 'sg_uf';
  if (slug === 'febre-amarela-epizootias') return 'uf_ocor';
  return null;
}

function App() {
  const [page, setPage] = useState('dashboard');
  const [diseases, setDiseases] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [loadingBase, setLoadingBase] = useState(true);
  const [baseError, setBaseError] = useState('');
  const [selectedDisease, setSelectedDisease] = useState('dengue');
  const [year, setYear] = useState('2024');
  const [locationValue, setLocationValue] = useState('');
  const [result, setResult] = useState(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState('');
  const [queryMessage, setQueryMessage] = useState('');
  const [search, setSearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [mapUF, setMapUF] = useState('29');
  const [mapStateSearch, setMapStateSearch] = useState('');
  const [mapGeo, setMapGeo] = useState(null);
  const [mapRows, setMapRows] = useState([]);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState('');
  const [mapNotice, setMapNotice] = useState('');
  const [mapSelected, setMapSelected] = useState(null);
  const [mapDetailLoading, setMapDetailLoading] = useState(false);
  const [map3D, setMap3D] = useState(false);
  const [compareFrom, setCompareFrom] = useState('2023');
  const [compareTo, setCompareTo] = useState('2024');
  const [comparison, setComparison] = useState(null);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState('');
  const canComparePeriod = ['dengue','zika','chikungunya','hanseniase','leptospirose','doenca-de-chagas','febre-amarela-epizootias'].includes(selectedDisease);


  const filteredMapStates = BRAZIL_STATES.filter(uf => (uf.name + ' ' + uf.abbr).toLocaleLowerCase('pt-BR').includes(mapStateSearch.toLocaleLowerCase('pt-BR').trim()));
  const currentDisease = diseases.find(item => item.slug === selectedDisease);
  const locationParam = allowedLocationFilter(selectedDisease);
  const rows = useMemo(() => extractRows(result?.data), [result]);
  const resultKeys = useMemo(() => {
    const keys = new Set();
    rows.slice(0, 30).forEach(row => Object.keys(row).forEach(key => keys.add(key)));
    return [...keys].slice(0, 8);
  }, [rows]);

  async function loadBase() {
    setLoadingBase(true);
    setBaseError('');
    try {
      const [catalog, historyResponse] = await Promise.all([
        api.get('/doencas'),
        api.get('/consultas?limit=8&offset=0')
      ]);
      setDiseases(catalog.data.items || []);
      setHistory(historyResponse.data.items || []);
      setHistoryTotal(historyResponse.data.total || 0);
    } catch (error) {
      setBaseError(error.response?.data?.error?.message || error.message || 'Não foi possível carregar os dados do servidor.');
    } finally {
      setLoadingBase(false);
    }
  }

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const response = await api.get('/consultas?limit=50&offset=0');
      setHistory(response.data.items || []);
      setHistoryTotal(response.data.total || 0);
    } catch (error) {
      setBaseError(error.response?.data?.error?.message || error.message || 'Não foi possível carregar o histórico.');
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => { loadBase(); }, []);

  useEffect(() => {
    if (page === 'historico') loadHistory();
  }, [page]);

  useEffect(() => { if (page === 'mapas' && !mapGeo && !mapLoading) loadEpidemiologicalMap(); }, [page]);



  async function handleMunicipalitySelect(place) {
    const municipalDiseases=['dengue','zika','chikungunya','hanseniase','leptospirose','doenca-de-chagas'];
    const stateDisease=selectedDisease==='febre-amarela-epizootias';
    setMapNotice('');
    setMapRows([]);
    setMapSelected({...place,value:null,records:[],fields:[],error:null});
    if (!municipalDiseases.includes(selectedDisease) && !stateDisease) {
      setMapSelected({...place,value:null,records:[],fields:[],error:'O conjunto de febre amarela (humanos e primatas) não oferece filtro territorial documentado. Ele pode ser consultado em “Consultar dados”, mas não pode ser associado a um município no mapa.'});
      return;
    }
    setMapDetailLoading(true);
    try {
      const ibgeCode=String(place.code||'').replace(/\D/g,'');
      const allRecords=[];
      const pageSize=1000;
      let offset=0,complete=true;
      for(let page=0;page<20;page++) {
        const params={limit:pageSize,offset};
        if(stateDisease) {
          params.uf_ocor=BRAZIL_STATES.find(uf=>uf.id===mapUF)?.abbr;
          params.ano_ocor=year;
        } else {
          const sinanCode=ibgeCode.length===7?ibgeCode.slice(0,6):ibgeCode;
          if(sinanCode.length!==6) throw new Error('Código municipal inválido para consulta ao SINAN.');
          params.id_municip=sinanCode;
          params.campos='nu_notific';
          params.nu_ano=year;
        }
        const response=await api.get('/doencas/'+selectedDisease+'/dados',{params,timeout:90000});
        const batch=extractRows(response.data);
        allRecords.push(...batch);
        if(batch.length<pageSize) break;
        offset+=pageSize;
        if(page===19) complete=false;
      }
      const count=allRecords.length;
      if(!stateDisease) setMapRows(count?[{code:ibgeCode,value:count,records:count}]:[]);
      const stateLabel=BRAZIL_STATES.find(uf=>uf.id===mapUF)?.name||'Estado selecionado';
      setMapSelected({...place,name:stateDisease?stateLabel+' (total estadual)':place.name,code:stateDisease?mapUF:ibgeCode,value:count,records:allRecords.slice(0,5),recordCount:count,complete,fields:allRecords[0]?Object.keys(allRecords[0]).slice(0,10):[],diseaseName:currentDisease?.name||selectedDisease,year,scope:stateDisease?'UF':'Município'});
      if(!count) setMapNotice('A consulta oficial não retornou notificações para este recorte. Isso não comprova ausência da doença; significa que nenhum registro foi encontrado com os filtros enviados.');
    } catch(error) {
      setMapSelected({...place,value:null,records:[],fields:[],error:error.response?.data?.error?.message || error.message || 'Não foi possível consultar este recorte.'});
    } finally {setMapDetailLoading(false);}
  }

  async function loadEpidemiologicalMap(stateId=mapUF) {
    setMapLoading(true); setMapError(''); setMapNotice(''); setMapGeo(null); setMapRows([]); setMapSelected(null);
    try {
      const [geometry,municipalities]=await Promise.all([
        axios.get('https://servicodados.ibge.gov.br/api/v3/malhas/estados/'+stateId,{params:{formato:'application/vnd.geo+json',intrarregiao:'municipio',qualidade:'minima'},timeout:45000}),
        axios.get('https://servicodados.ibge.gov.br/api/v1/localidades/estados/'+stateId+'/municipios',{timeout:45000})
      ]);
      if(!geometry.data?.features?.length) throw new Error('O IBGE não retornou a malha municipal deste estado.');
      const namesByCode=new Map((municipalities.data||[]).map(item=>[String(item.id),item.nome]));
      const namedGeo={...geometry.data,features:geometry.data.features.map(feature=>{
        const props=feature.properties||{};
        const code=String(props.codarea??props.CD_MUN??props.id??props.codigo??props.geocodigo??'');
        return {...feature,properties:{...props,nome:namesByCode.get(code)||props.nome||props.NM_MUN||props.name||'Município '+code}};
      })};
      setMapGeo(namedGeo);

      // Somente conjuntos com filtro estadual documentado são consultados em lote.
      const stateAbbr=BRAZIL_STATES.find(uf=>uf.id===stateId)?.abbr;
      const supportsStateFilter=['hanseniase','leptospirose','doenca-de-chagas'].includes(selectedDisease);
      if(supportsStateFilter && stateAbbr) {
        const statewideRecords=[];
        let complete=true;
        for(let pageIndex=0;pageIndex<5;pageIndex++) {
          const response=await api.get('/doencas/'+selectedDisease+'/dados',{params:{sg_uf:stateAbbr,nu_ano:year,limit:1000,offset:pageIndex*1000},timeout:90000});
          const batch=extractRows(response.data);
          statewideRecords.push(...batch);
          if(batch.length<1000) break;
          if(pageIndex===4) complete=false;
        }
        const grouped=new Map();
        statewideRecords.forEach(record=>{
          const rawCode=record.id_municip??record.ID_MUNIC??record.idMunicip;
          if(rawCode===undefined||rawCode===null||String(rawCode).trim()==='') return;
          const code=String(rawCode).replace(/\\D/g,'').slice(0,6);
          if(code.length!==6) return;
          grouped.set(code,(grouped.get(code)||0)+1);
        });
        setMapRows([...grouped.entries()].map(([code,value])=>({code,value,records:value})));
        setMapNotice('Dados estaduais carregados pela API oficial e agrupados pelo campo id_municip. O mapa mostra registros retornados por município; esse campo identifica o município informado no conjunto e não deve ser interpretado automaticamente como residência do paciente.'+(complete?'':' A consulta atingiu o limite de 5.000 registros e pode estar incompleta.')+' Total retornado nesta consulta: '+formatNumber(statewideRecords.length)+'.');
      } else {
        setMapNotice('Malha municipal carregada. Para este conjunto, a API não oferece filtro estadual documentado para carregar todos os municípios em lote. Selecione um município para consultar individualmente quando houver filtro municipal disponível.');
      }
    } catch(error) {
      setMapError(error.response?.data?.error?.message || error.message || 'Não foi possível carregar a malha oficial do IBGE ou consultar os dados.');
    } finally { setMapLoading(false); }
  }

  async function runPeriodComparison() {
    if (!currentDisease || !canComparePeriod || !/^\\d{4}$/.test(compareFrom) || !/^\\d{4}$/.test(compareTo) || compareFrom === compareTo) {
      setComparisonError('Escolha dois anos diferentes e válidos para este conjunto.');
      return;
    }
    setComparisonLoading(true);
    setComparisonError('');
    setComparison(null);
    const yearField = selectedDisease === 'febre-amarela-epizootias' ? 'ano_ocor' : 'nu_ano';
    const baseFilters = {};
    if (locationParam && locationValue.trim()) baseFilters[locationParam] = locationValue.trim().toUpperCase();
    try {
      const periods = await Promise.all([compareFrom, compareTo].map(async period => {
        const response = await api.post('/doencas/' + selectedDisease + '/consultas', {
          ...baseFilters,
          [yearField]: period,
          limit: '1000'
        });
        return {
          year: period,
          records: extractRows(response.data?.data).length,
          sourceUrl: response.data?.sourceUrl || '',
          fetchedAt: response.data?.fetchedAt || null
        };
      }));
      setComparison({ disease: currentDisease.name, periods, location: locationValue || 'Todas as localidades', fetchedAt: new Date().toISOString() });
      await loadHistory();
    } catch (error) {
      setComparisonError(error.response?.data?.error?.message || error.message || 'Não foi possível comparar os períodos.');
    } finally {
      setComparisonLoading(false);
    }
  }

  async function runQuery(event) {
    event.preventDefault();
    if (!currentDisease) return;
    setQueryLoading(true);
    setQueryError('');
    setQueryMessage('');
    setResult(null);
    const filters = {};
    if (year && ['dengue','zika','chikungunya','hanseniase','leptospirose','doenca-de-chagas'].includes(selectedDisease)) filters.nu_ano = year;
    if (year && selectedDisease === 'febre-amarela-epizootias') filters.ano_ocor = year;
    if (locationParam && locationValue.trim()) filters[locationParam] = locationValue.trim().toUpperCase();
    filters.limit = '100';

    try {
      const response = await api.post(`/doencas/${selectedDisease}/consultas`, filters);
      setResult(response.data);
      setQueryMessage('Consulta realizada e metadados registrados no histórico.');
      await loadHistory();
    } catch (error) {
      setQueryError(error.response?.data?.error?.message || (error.code === 'ECONNABORTED' ? 'A consulta demorou mais que o esperado. Tente novamente.' : error.message) || 'Falha ao consultar os dados.');
    } finally {
      setQueryLoading(false);
    }
  }

  const filteredDiseases = diseases.filter(item =>
    (item.name + ' ' + item.category).toLowerCase().includes(search.toLowerCase())
  );

  const numericChart = useMemo(() => {
    if (!rows.length) return [];
    const keys = Object.keys(rows[0]);
    const yearKey = keys.find(key => /ano|year/i.test(key));
    const numericKey = keys.find(key => rows.some(row => typeof row[key] === 'number' && Number.isFinite(row[key])));
    if (!numericKey) return [];
    if (yearKey) {
      const grouped = new Map();
      rows.forEach(row => {
        const label = String(row[yearKey] ?? 'Não informado');
        grouped.set(label, (grouped.get(label) || 0) + Number(row[numericKey] || 0));
      });
      return [...grouped.entries()].slice(0, 12).map(([periodo, total]) => ({ periodo, total }));
    }
    return rows.slice(0, 10).map((row, index) => ({
      periodo: String(row[ keys.find(key => typeof row[key] === 'string') ] || `Registro ${index + 1}`).slice(0, 18),
      total: Number(row[numericKey] || 0)
    }));
  }, [rows]);

  const categoryChart = useMemo(() => {
    if (!rows.length) return { field: '', data: [] };
    const excluded = /(^id$|^id_|codigo|c[oó]digo|cep|cpf|cns|^nu_notific$)/i;
    const candidates = Object.keys(rows[0]).filter(key => !excluded.test(key));
    let best = null;
    for (const field of candidates) {
      const values = rows.map(row => row[field]).filter(value => value !== null && value !== undefined && String(value).trim() !== '');
      if (!values.length || values.some(value => typeof value === 'object')) continue;
      const counts = new Map();
      values.forEach(value => { const label = String(value).trim(); counts.set(label, (counts.get(label) || 0) + 1); });
      if (counts.size < 2 || counts.size > 20) continue;
      const score = counts.size <= 12 ? 2 : 1;
      if (!best || score > best.score) best = { field, score, data: [...counts.entries()].map(([categoria, registros]) => ({ categoria, registros })).sort((a,b)=>b.registros-a.registros).slice(0,12) };
    }
    return best ? { field: best.field, data: best.data } : { field: '', data: [] };
  }, [rows]);

  const activePage = NAV.find(item => item.id === page)?.label || 'Visão geral';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">+</div>
          <div><strong>Saúde em Dados</strong><small>BRASIL · VIGILÂNCIA</small></div>
        </div>
        <div className="nav-caption">MENU PRINCIPAL</div>
        <nav className="nav flex-column">
          {NAV.map(item => (
            <button key={item.id} className={`nav-link nav-button ${page === item.id ? 'active' : ''}`} onClick={() => setPage(item.id)}>
              <span className="nav-icon">{item.icon}</span>{item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="source-indicator"><span className="pulse-dot" /> API do Ministério da Saúde</div>
          <small>Plataforma acadêmica · AV1</small>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark">+</span><strong>Saúde em Dados Brasil</strong></div>
          <div className="breadcrumb-label">Plataforma <span>/</span> {activePage}</div>
          <div className="topbar-right"><span className="live-dot" /> Dados públicos oficiais</div>
        </header>

        <div className="content-wrap">
          {baseError && <div className="alert alert-warning d-flex justify-content-between align-items-center"><span>{baseError}</span><button className="btn btn-sm btn-outline-dark" onClick={loadBase}>Tentar novamente</button></div>}

          {page === 'dashboard' && (
            <>
              <section className="hero-banner">
                <div className="hero-copy">
                  <span className="hero-kicker">PLATAFORMA DE DADOS EM SAÚDE · BRASIL</span>
                  <h1>Informação confiável para compreender a saúde pública.</h1>
                  <p>Explore conjuntos epidemiológicos oficiais, realize consultas por período e região e acompanhe os registros gerados pela plataforma.</p>
                  <div className="hero-actions">
                    <button className="btn btn-light hero-primary" onClick={() => setPage('consultas')}>Começar uma consulta <span>↗</span></button>
                    <button className="btn hero-secondary" onClick={() => setPage('doencas')}>Explorar conjuntos</button>
                  </div>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="hero-orbit orbit-one"></div><div className="hero-orbit orbit-two"></div>
                  <div className="hero-cross">+</div><div className="hero-data-card"><span>BASE PÚBLICA</span><strong>Saúde<br/>em dados</strong><small>BRASIL · DATASUS</small></div>
                </div>
              </section>
              <section className="stats-grid">
                <StatCard label="Conjuntos disponíveis" value={loadingBase ? '…' : diseases.length} detail="Catálogo oficial integrado" icon="▤" />
                <StatCard label="Consultas registradas" value={loadingBase ? '…' : formatNumber(historyTotal)} detail="Histórico no Supabase" icon="◷" />
                <StatCard label="Fonte de dados" value="DATASUS" detail="Ministério da Saúde" icon="⌁" />
                <StatCard label="Atualização" value="Sob demanda" detail="Consulta em tempo real" icon="↻" />
              </section>
              <section className="integration-strip">
                <div className="integration-heading"><div><span className="eyebrow">FLUXO DE INFORMAÇÃO</span><h2>Da fonte oficial à análise</h2></div><span className="integration-status"><i></i> Plataforma operacional</span></div>
                <div className="integration-steps">
                  <div className="integration-step"><span className="step-number">01</span><div><strong>Fonte oficial</strong><small>API de Dados Abertos do Ministério da Saúde</small></div></div>
                  <span className="step-arrow">→</span>
                  <div className="integration-step"><span className="step-number">02</span><div><strong>Consulta segura</strong><small>Backend Node.js e Express</small></div></div>
                  <span className="step-arrow">→</span>
                  <div className="integration-step"><span className="step-number">03</span><div><strong>Histórico</strong><small>Metadados persistidos no Supabase</small></div></div>
                  <span className="step-arrow">→</span>
                  <div className="integration-step"><span className="step-number">04</span><div><strong>Visualização</strong><small>Indicadores e registros retornados</small></div></div>
                </div>
              </section>
              <section className="dashboard-grid">
                <div className="panel panel-large">
                  <div className="panel-heading"><div><h2>Explorar dados epidemiológicos</h2><p>Selecione um conjunto para consultar informações oficiais.</p></div><span className="panel-tag">DADOS REAIS</span></div>
                  {loadingBase ? <Loading /> : diseases.length ? (
                    <div className="disease-grid">
                      {diseases.slice(0, 6).map(item => <button className="disease-tile" key={item.slug} onClick={() => { setSelectedDisease(item.slug); setPage('consultas'); }}>
                        <span className="tile-icon">⌁</span><span><strong>{item.name}</strong><small>{item.category}</small></span><span className="tile-arrow">↗</span>
                      </button>)}
                    </div>
                  ) : <EmptyState text="O catálogo não retornou conjuntos disponíveis." />}
                </div>
                <div className="panel">
                  <div className="panel-heading"><div><h2>Atividade recente</h2><p>Últimas consultas registradas</p></div></div>
                  {history.length ? <div className="recent-list">{history.slice(0,5).map(item => <div className="recent-item" key={item.id}><span className="recent-icon">⌕</span><div><strong>{item.doencas?.name || 'Consulta epidemiológica'}</strong><small>{item.ano || 'Período não informado'} · {new Date(item.created_at).toLocaleDateString('pt-BR')}</small></div></div>)}</div> : <EmptyState text="Nenhuma consulta registrada ainda." />}
                  <button className="text-button" onClick={() => setPage('historico')}>Ver histórico completo →</button>
                </div>
              </section>
              <section className="info-strip"><span className="info-icon">i</span><div><strong>Sobre os indicadores</strong><p>Os indicadores são apresentados somente quando existem dados retornados pela fonte oficial. O catálogo e o histórico não representam contagens epidemiológicas.</p></div></section>
            </>
          )}

          {page === 'doencas' && (
            <>
              <section className="page-heading"><div><div className="eyebrow">CATÁLOGO OFICIAL</div><h1>Doenças e agravos</h1><p>Conjuntos epidemiológicos disponíveis para consulta na API do Ministério da Saúde.</p></div></section>
              <div className="toolbar"><div className="search-box"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar doença ou categoria..." /></div><span className="muted-count">{filteredDiseases.length} conjunto(s)</span></div>
              {loadingBase ? <Loading /> : <div className="catalog-grid">{filteredDiseases.map(item => <article className="catalog-card" key={item.slug}><div className="catalog-card-top"><span className="tile-icon">⌁</span><span className="category-pill">{item.category}</span></div><h3>{item.name}</h3><p>{item.reference || 'Conjunto de dados epidemiológicos públicos.'}</p><div className="catalog-footer"><code>{item.endpoint}</code><button onClick={() => {setSelectedDisease(item.slug);setPage('consultas');}}>Consultar →</button></div></article>)}</div>}
              {!loadingBase && !filteredDiseases.length && <EmptyState text="Nenhuma doença corresponde à sua busca." />}
            </>
          )}

          {page === 'consultas' && (
            <>
              <section className="page-heading"><div><div className="eyebrow">CONSULTA À FONTE OFICIAL</div><h1>Consultar dados</h1><p>Defina os filtros e registre a consulta no histórico.</p></div></section>
              <div className="query-layout">
                <form className="panel query-panel" onSubmit={runQuery}>
                  <div className="panel-heading"><div><h2>Parâmetros da consulta</h2><p>Os filtros são enviados ao endpoint específico do conjunto selecionado.</p></div></div>
                  <label className="form-label">Doença ou conjunto</label>
                  <select className="form-select custom-select" value={selectedDisease} onChange={e => {setSelectedDisease(e.target.value);setLocationValue('');setResult(null);}} required>
                    {diseases.map(item => <option value={item.slug} key={item.slug}>{item.name}</option>)}
                  </select>
                  {currentDisease && <div className="endpoint-note"><strong>{currentDisease.category}</strong><span>{currentDisease.endpoint}</span></div>}
                  {['dengue','zika','chikungunya','hanseniase','leptospirose','doenca-de-chagas','febre-amarela-epizootias'].includes(selectedDisease) && <>
                    <label className="form-label mt-3">Ano de referência</label>
                    <input className="form-control" inputMode="numeric" maxLength="4" pattern="[0-9]{4}" value={year} onChange={e => setYear(e.target.value)} placeholder="Ex.: 2024" />
                  </>}
                  {locationParam && <>
                    <label className="form-label mt-3">{locationParam === 'id_municip' ? 'Código IBGE do município' : 'UF'}</label>
                    {locationParam === 'sg_uf' || locationParam === 'uf_ocor' ?
                      <select className="form-select" value={locationValue} onChange={e => setLocationValue(e.target.value)}><option value="">Todas as UFs</option>{UF_OPTIONS.map(uf => <option key={uf}>{uf}</option>)}</select> :
                      <input className="form-control" value={locationValue} onChange={e => setLocationValue(e.target.value.replace(/\D/g,''))} placeholder="Código IBGE (até 7 dígitos)" maxLength="7" />}
                  </>}
                  <div className="filter-note">A consulta usa os parâmetros aceitos pelo conjunto selecionado. A consulta respeita os filtros aceitos pelo conjunto. O limite desta solicitação é de até 100 registros; a prévia não representa necessariamente o total disponível.</div>
                  <button className="btn btn-primary-custom w-100 mt-4" type="submit" disabled={queryLoading || loadingBase || !currentDisease}>{queryLoading ? 'Consultando fonte oficial…' : 'Executar consulta e registrar'}</button>
                  {queryError && <div className="alert alert-danger mt-3 mb-0">{queryError}</div>}
                  {queryMessage && <div className="alert alert-success mt-3 mb-0">{queryMessage}</div>}
                </form>
                <div className="panel source-panel"><div className="source-big-icon">⌁</div><h3>Fonte dos dados</h3><p>Ministério da Saúde — API de Dados Abertos</p><div className="source-detail"><span>Origem</span><strong>apidadosabertos.saude.gov.br</strong></div><div className="source-detail"><span>Persistência</span><strong>Supabase PostgreSQL</strong></div><div className="source-detail"><span>Privacidade</span><strong>Dados públicos agregados</strong></div><small>Esta plataforma tem finalidade informativa e acadêmica. Não realiza diagnóstico.</small></div>
              </div>
              <section className="panel period-compare-panel">
                <div className="panel-heading"><div><h2>Comparar períodos</h2><p>Consulta o mesmo conjunto em dois anos e aplica o filtro territorial informado acima, quando disponível.</p></div></div>
                <div className="period-compare-controls">
                  <label>Período inicial<input className="form-control" inputMode="numeric" maxLength="4" value={compareFrom} onChange={e=>setCompareFrom(e.target.value.replace(/\\D/g,''))}/></label>
                  <label>Período final<input className="form-control" inputMode="numeric" maxLength="4" value={compareTo} onChange={e=>setCompareTo(e.target.value.replace(/\\D/g,''))}/></label>
                  <button className="btn btn-primary-custom" type="button" onClick={runPeriodComparison} disabled={!canComparePeriod || comparisonLoading || !currentDisease}>{comparisonLoading?'Consultando os dois períodos…':'Comparar anos'}</button>
                </div>
                {!canComparePeriod && <p className="muted-note">Este conjunto não possui filtro anual documentado na configuração atual da API.</p>}
                {comparisonError && <div className="alert alert-warning mt-3 mb-0">{comparisonError}</div>}
                {comparison && <><p className="muted-note mt-3 mb-2">{comparison.disease} · {comparison.location} · Cada período mostra até 1.000 registros retornados pela API; os valores não devem ser interpretados como total epidemiológico.</p><div className="chart-wrap"><ResponsiveContainer width="100%" height={250}><BarChart data={comparison.periods}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="year"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="records" name="Registros retornados" fill="#12a69c" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div><div className="period-compare-summary">{comparison.periods.map(item=><div key={item.year}><small>{item.year}</small><strong>{formatNumber(item.records)}</strong><span>registros retornados</span></div>)}</div></>}
              </section>
              {result && <section className="results-section">
                <div className="results-heading"><div><div className="eyebrow">RESPOSTA DA API OFICIAL</div><h2>Resultado: {result.disease?.name}</h2><p>Referência: {result.referencePeriod || 'Não informada'} · Consulta registrada no histórico.</p></div><span className="success-pill">✓ Consulta registrada</span></div>
                <div className="result-summary"><div><small>Registros retornados</small><strong>{formatNumber(rows.length)}</strong></div><div><small>Período de referência</small><strong>{result.referencePeriod || '—'}</strong></div><div><small>Identificador</small><strong className="id-value">{result.consultationId}</strong></div></div>
                <div className="result-actions">
                  <div className="result-source-meta"><span className="source-live-dot"></span><span>Resposta recebida da fonte oficial</span><small>{result.fetchedAt ? new Date(result.fetchedAt).toLocaleString('pt-BR') : 'Horário não informado'}</small></div>
                  <div className="result-action-buttons">
                    <button className="btn btn-primary-custom" type="button" disabled={!rows.length} onClick={() => exportRowsCsv(rows,'saude-dados-'+selectedDisease+'-'+year+'.csv')}>↓ Exportar CSV</button>
                    <button className="btn btn-outline-secondary" type="button" onClick={() => window.print()}>Imprimir / PDF</button>
                  </div>
                </div>
                {numericChart.length > 1 && <div className="panel chart-panel"><div className="panel-heading"><div><h2>Visualização dos resultados</h2><p>Gráfico construído a partir de campos numéricos retornados pela API.</p></div></div><div className="chart-wrap"><ResponsiveContainer width="100%" height={280}><AreaChart data={numericChart}><defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2774d8" stopOpacity={0.25}/><stop offset="95%" stopColor="#2774d8" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9eef5"/><XAxis dataKey="periodo" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Area type="monotone" dataKey="total" stroke="#2774d8" fill="url(#chartFill)" strokeWidth={2}/></AreaChart></ResponsiveContainer></div></div>}
                <div className="panel table-panel"><div className="panel-heading"><div><h2>Dados retornados</h2><p>{rows.length ? 'Prévia dos registros recebidos nesta resposta. A quantidade exibida corresponde à página retornada, não necessariamente ao total nacional.' : 'A resposta não contém uma lista de registros tabulares.'}</p></div></div>{rows.length && resultKeys.length ? <div className="table-responsive"><table className="table data-table"><thead><tr>{resultKeys.map(key => <th key={key}>{key}</th>)}</tr></thead><tbody>{rows.slice(0,20).map((row,index)=><tr key={index}>{resultKeys.map(key=><td key={key}>{displayValue(row[key])}</td>)}</tr>)}</tbody></table></div> : <EmptyState text="A API respondeu, mas não retornou registros tabulares para exibição nesta consulta." />}</div>
                <div className="source-footnote">Fonte: <a href={result.sourceUrl} target="_blank" rel="noreferrer">abrir consulta oficial ↗</a> · Obtido em {result.fetchedAt ? new Date(result.fetchedAt).toLocaleString('pt-BR') : '—'}</div>
              </section>}
            </>
          )}

          {page === 'historico' && (
            <>
              <section className="page-heading"><div><div className="eyebrow">REGISTROS DE CONSULTA</div><h1>Histórico</h1><p>Consultas realizadas e metadados persistidos no Supabase.</p></div><button className="btn btn-outline-primary" onClick={loadHistory} disabled={historyLoading}>{historyLoading ? 'Atualizando…' : '↻ Atualizar'}</button></section>
              <div className="panel table-panel"><div className="panel-heading"><div><h2>Consultas registradas</h2><p>{historyTotal} registro(s) no histórico</p></div></div>{historyLoading ? <Loading /> : history.length ? <div className="table-responsive"><table className="table data-table"><thead><tr><th>Doença</th><th>Ano</th><th>UF</th><th>Município</th><th>Fonte</th><th>Data da consulta</th></tr></thead><tbody>{history.map(item=><tr key={item.id}><td><strong>{item.doencas?.name || '—'}</strong></td><td>{item.ano || '—'}</td><td>{item.uf || '—'}</td><td>{item.municipio || '—'}</td><td>{item.fonte || '—'}</td><td>{item.created_at ? new Date(item.created_at).toLocaleString('pt-BR') : '—'}</td></tr>)}</tbody></table></div> : <EmptyState text="Nenhuma consulta registrada. Acesse Consultar dados para realizar a primeira." />}</div>
            </>
          )}



          {page === 'mapas' && (
            <>
              <section className="page-heading"><div><div className="eyebrow">VIGILÂNCIA TERRITORIAL</div><h1>Mapa epidemiológico</h1><p>Malhas oficiais do IBGE e registros consultados na API do Ministério da Saúde.</p></div></section>
              <section className="panel live-map-controls"><div className="map-filters">
                <label className="map-state-filter">Pesquisar estado
                  <input className="form-control" type="search" list="brazil-state-options" value={mapStateSearch} onChange={e=>{const value=e.target.value;setMapStateSearch(value);const match=BRAZIL_STATES.find(uf=>uf.name.toLocaleLowerCase('pt-BR')===value.trim().toLocaleLowerCase('pt-BR')||uf.abbr.toLowerCase()===value.trim().toLowerCase());if(match){setMapUF(match.id);loadEpidemiologicalMap(match.id);}}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();const match=filteredMapStates[0];if(match){setMapUF(match.id);setMapStateSearch(match.name);loadEpidemiologicalMap(match.id);}}}} placeholder="Digite Bahia, BA, São Paulo..." aria-label="Pesquisar estado por nome ou sigla"/>
                  <datalist id="brazil-state-options">{BRAZIL_STATES.map(uf=><option key={uf.id} value={uf.name}>{uf.abbr}</option>)}{BRAZIL_STATES.map(uf=><option key={'sigla-'+uf.id} value={uf.abbr}>{uf.name}</option>)}</datalist>
                  <select className="form-select" value={mapUF} onChange={e=>{setMapUF(e.target.value);setMapSelected(null);const uf=BRAZIL_STATES.find(item=>item.id===e.target.value);if(uf)setMapStateSearch(uf.name);loadEpidemiologicalMap(e.target.value);}}>
                    {BRAZIL_STATES.map(uf=><option key={uf.id} value={uf.id}>{uf.name} ({uf.abbr})</option>)}
                  </select>
                  {!filteredMapStates.length&&<small className="map-state-empty">Nenhum estado encontrado. Pesquise pelo nome ou sigla.</small>}
                </label>
                <label>Doença<select className="form-select" value={selectedDisease} onChange={e=>{setSelectedDisease(e.target.value);setMapSelected(null);}}>{diseases.map(d=><option key={d.slug} value={d.slug}>{d.name}</option>)}</select></label>
                <label>Ano de referência<input className="form-control" inputMode="numeric" maxLength="4" value={year} onChange={e=>setYear(e.target.value)}/></label>
                <div className="map-action-wrap"><button className="btn btn-primary-custom" onClick={loadEpidemiologicalMap} disabled={mapLoading}>{mapLoading?'Carregando…':'Atualizar mapa'}</button></div>
              </div><div className="map-source-line"><span>Malha territorial: IBGE</span><span>Dados epidemiológicos: Ministério da Saúde</span></div></section>
              <div className="live-map-layout">
                <section className="panel live-map-panel"><div className="panel-heading"><div><h2>{BRAZIL_STATES.find(x=>x.id===mapUF)?.name || 'Brasil'} · municípios</h2><p>Selecione um município para consultar o valor encontrado.</p></div><div className="map-view-actions"><button type="button" className={'btn btn-sm '+(map3D?'btn-primary-custom':'btn-outline-secondary')} onClick={()=>setMap3D(value=>!value)} aria-pressed={map3D}>{map3D?'Visão 3D ativada':'Ativar visão 3D'}</button><span className="panel-tag">MALHA OFICIAL</span></div></div>
                  {mapLoading?<Loading/>:mapError?<div className="alert alert-warning">{mapError}</div>:mapGeo?<><MunicipalityChoropleth geo={mapGeo} rows={mapRows} selected={mapSelected} onSelect={handleMunicipalitySelect} mode3D={map3D}/>{mapNotice&&<div className="alert alert-warning mt-3">{mapNotice}</div>}</>:<EmptyState text="Carregue a malha do IBGE e consulte os dados oficiais."/>}
                  <div className="map-legend"><span><i className="legend-low"/> Menor</span><span><i className="legend-mid"/> Intermediário</span><span><i className="legend-high"/> Maior</span><span><i className="legend-none"/> Sem dado</span></div>
                </section>
                <section className="panel map-details live-map-details"><h2>{mapSelected?.name || 'Detalhes do território'}</h2>
                  {mapSelected?<><div className="meta-tags"><span>{mapSelected.scope==='UF'?'UF':'IBGE'}: {mapSelected.code}</span><span>{mapSelected.diseaseName||currentDisease?.name||selectedDisease}</span><span>Ano: {mapSelected.year||year}</span></div>{mapDetailLoading?<Loading/>:mapSelected.error?<div className="alert alert-warning">{mapSelected.error}</div>:<><div className={mapSelected.recordCount>0?'alert alert-success':'alert alert-secondary'}><strong>{mapSelected.recordCount>0?'Com notificações registradas':'Nenhuma notificação retornada'}</strong><div>{formatNumber(mapSelected.recordCount??0)} registro(s) encontrados para {mapSelected.name}, em {mapSelected.year||year}.</div></div>{mapSelected.complete===false&&<p className="text-warning">Resultado parcial: limite de páginas atingido.</p>}{mapSelected.fields?.length>0&&<div className="municipality-fields">{mapSelected.fields.map(field=><span key={field}>{field}</span>)}</div>}</>}</>:<p>Selecione um município no mapa ou na lista para consultar o nome, a situação e a quantidade de notificações da doença escolhida.</p>}
                  <hr/><h3>Resumo da consulta</h3><div className="map-kpi"><span>Municípios na malha</span><strong>{mapGeo?.features?.length?formatNumber(mapGeo.features.length):'—'}</strong></div><div className="map-kpi"><span>Municípios consultados</span><strong>{mapRows.length?formatNumber(mapRows.length):'—'}</strong></div><small>Áreas sem correspondência permanecem sem valor. A escala não representa risco ou incidência populacional.</small>
                </section>
              </div>
              <div className="source-footnote">Geometrias: <a href="https://servicodados.ibge.gov.br/api/docs/malhas" target="_blank" rel="noreferrer">API de Malhas do IBGE ↗</a> · Dados: <a href="https://apidadosabertos.saude.gov.br/" target="_blank" rel="noreferrer">Ministério da Saúde ↗</a></div>
            </>
          )}
          {page === 'indicadores' && (
            <>
              <section className="page-heading"><div><div className="eyebrow">LEITURA CRÍTICA</div><h1>Dashboard de indicadores</h1><p>Indicadores derivados somente de consultas reais; seletores não simulam conexão com uma fonte.</p></div></section>
              <div className="demo-warning">ATENÇÃO · SEM CONSULTA REAL, OS INDICADORES PERMANECEM INDISPONÍVEIS. NÃO REPRESENTAM A SITUAÇÃO EPIDEMIOLÓGICA DO BRASIL.</div>
              <section className="panel indicator-controls"><div className="indicator-filter-grid"><label>Origem visualizada<select className="form-select" value={result?'consulta':'nenhuma'} onChange={e=>{if(e.target.value==='nenhuma')setResult(null);}}><option value="nenhuma">Nenhuma consulta selecionada</option><option value="consulta" disabled={!result}>Consulta oficial realizada</option></select></label><label>Doença<select className="form-select" value={selectedDisease} onChange={e=>setSelectedDisease(e.target.value)}>{(diseases.length?diseases:[{slug:'dengue',name:'Dengue'}]).map(d=><option key={d.slug} value={d.slug}>{d.name}</option>)}</select></label><label>Período<select className="form-select" value={year} onChange={e=>setYear(e.target.value)}><option value="2024">2024</option><option value="2023">2023</option><option value="2022">2022</option></select></label></div>
                <div className="map-warning">{result?'Consulta oficial carregada. Os números abaixo usam apenas os registros retornados.':'Nenhuma consulta oficial selecionada. Realize uma consulta na área “Consultar dados” para habilitar indicadores.'}</div>
                <div className="export-actions"><button className="btn btn-primary-custom" disabled={!result||!rows.length} onClick={()=>exportRowsCsv(rows,'saude-dados-'+selectedDisease+'-'+year+'.csv')}>⇩ Exportar CSV agregado</button><button className="btn btn-outline-secondary" disabled={!result||!rows.length} onClick={()=>copyRowsCsv(rows)}>▢ Copiar CSV</button></div><small className="muted-note">A exportação inclui somente os registros retornados pela API e não cria estimativas.</small>
              </section>
              <div className="indicator-cards"><StatCard label="Registros retornados" value={result?formatNumber(rows.length):'—'} detail={result?'Fonte oficial consultada':'Sem consulta'} icon="▤"/><StatCard label="Territórios identificáveis" value="—" detail="Aguardando campo territorial" icon="⌖"/><StatCard label="Fontes oficiais conectadas" value={result?'1':'0'} detail={result?'Consulta validada':'Nenhuma nesta sessão'} icon="⌁"/><StatCard label="Taxa calculável" value="Não" detail="Sem denominador populacional" icon="%"/></div>
              <div className="dashboard-grid"><section className="panel"><h2>Distribuição dos registros retornados</h2>{categoryChart.data.length?<><p className="muted-note">Contagem de linhas por categoria do campo <strong>{categoryChart.field}</strong>. Não representa incidência nem total nacional.</p><div className="chart-wrap"><ResponsiveContainer width="100%" height={250}><BarChart data={categoryChart.data}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="categoria" interval={0} angle={-15} textAnchor="end" height={65}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="registros" name="Registros retornados" fill="#12a69c" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></>:<EmptyState text="Não há campo categórico com quantidade de valores adequada para uma distribuição confiável."/>}</section><section className="panel"><h2>Disponibilidade de campos</h2><p>{rows.length?'Campos presentes na resposta: '+resultKeys.join(', ')+'.':'Sexo, faixa etária, bairro, classificação de caso e população: não disponíveis sem consulta.'}</p><div className="map-warning">Notificações não são necessariamente casos confirmados. Incidência requer população compatível e fonte identificada. Disponibilidade de leitos não equivale à ocupação.</div></section></div>
              <section className="panel calculator-panel"><h2>Indicadores & calculadora metodológica</h2><p className="muted-note">Insira valores hipotéticos para estudar a fórmula. Nenhum valor é carregado automaticamente como população oficial.</p><RateCalculator/></section>
            </>
          )}

          {page === 'sobre' && (
            <>
              <section className="page-heading"><div><div className="eyebrow">SOBRE A PLATAFORMA</div><h1>Saúde em Dados Brasil</h1><p>Uma ferramenta acadêmica para explorar informações epidemiológicas públicas.</p></div></section>
              <div className="about-grid"><article className="panel about-card"><span className="about-icon">◎</span><h2>Objetivo</h2><p>Facilitar a consulta e a visualização de conjuntos de dados epidemiológicos disponibilizados publicamente pelo Ministério da Saúde, respeitando os campos e formatos de cada fonte.</p></article><article className="panel about-card"><span className="about-icon">⌘</span><h2>Arquitetura tecnológica</h2><ul><li>React.js + Vite e Bootstrap 5</li><li>Axios para comunicação HTTP</li><li>Recharts para gráficos</li><li>Node.js + Express no backend</li><li>Supabase PostgreSQL para histórico</li><li>Vercel (frontend) e Render (API)</li></ul></article><article className="panel about-card"><span className="about-icon">↗</span><h2>Fontes oficiais</h2><p>Os conjuntos são consultados na API de Dados Abertos do Ministério da Saúde. Cada resposta mantém a referência da fonte e a data de obtenção quando disponíveis.</p><a href="https://apidadosabertos.saude.gov.br/" target="_blank" rel="noreferrer">Documentação oficial ↗</a></article><article className="panel about-card"><span className="about-icon">⚑</span><h2>Uso responsável</h2><p>A plataforma tem finalidade acadêmica e informativa. Não realiza diagnóstico, não substitui autoridades de saúde e não deve ser usada isoladamente para decisões clínicas.</p></article></div>
              <section className="limitations-panel">
                <div><span className="eyebrow">TRANSPARÊNCIA</span><h2>Limitações e interpretação dos dados</h2><p>Os resultados dependem da disponibilidade, atualização, estrutura e qualidade de cada conjunto publicado pela fonte oficial.</p></div>
                <ul><li>Nem todos os conjuntos aceitam os mesmos filtros ou possuem os mesmos campos.</li><li>Ausência de registros na resposta não significa necessariamente ausência da doença.</li><li>Gráficos são montados a partir dos campos numéricos retornados; não representam estimativas independentes.</li><li>O histórico registra metadados das consultas e não deve ser interpretado como total de casos.</li></ul>
              </section>
            </>
          )}
          <footer className="footer"><span>© {new Date().getFullYear()} Saúde em Dados Brasil</span><span>Dados públicos · Finalidade acadêmica</span></footer>
        </div>
      </main>
    </div>
  );
}



const BRAZIL_STATES = [
{id:'12',abbr:'AC',name:'Acre'},{id:'27',abbr:'AL',name:'Alagoas'},{id:'16',abbr:'AP',name:'Amapá'},{id:'13',abbr:'AM',name:'Amazonas'},{id:'29',abbr:'BA',name:'Bahia'},{id:'23',abbr:'CE',name:'Ceará'},{id:'53',abbr:'DF',name:'Distrito Federal'},{id:'32',abbr:'ES',name:'Espírito Santo'},{id:'52',abbr:'GO',name:'Goiás'},{id:'21',abbr:'MA',name:'Maranhão'},{id:'51',abbr:'MT',name:'Mato Grosso'},{id:'50',abbr:'MS',name:'Mato Grosso do Sul'},{id:'31',abbr:'MG',name:'Minas Gerais'},{id:'15',abbr:'PA',name:'Pará'},{id:'25',abbr:'PB',name:'Paraíba'},{id:'41',abbr:'PR',name:'Paraná'},{id:'26',abbr:'PE',name:'Pernambuco'},{id:'22',abbr:'PI',name:'Piauí'},{id:'33',abbr:'RJ',name:'Rio de Janeiro'},{id:'24',abbr:'RN',name:'Rio Grande do Norte'},{id:'43',abbr:'RS',name:'Rio Grande do Sul'},{id:'11',abbr:'RO',name:'Rondônia'},{id:'14',abbr:'RR',name:'Roraima'},{id:'42',abbr:'SC',name:'Santa Catarina'},{id:'35',abbr:'SP',name:'São Paulo'},{id:'28',abbr:'SE',name:'Sergipe'},{id:'17',abbr:'TO',name:'Tocantins'}
];
function MunicipalityChoropleth({geo,rows,selected,onSelect,mode3D=false}) {
  const features=geo.features||[];const values=new Map(rows.map(r=>[String(r.code).slice(0,6),r.value]));const points=[];
  function walk(c){if(typeof c[0]==='number'){points.push(c);return;}c.forEach(walk);}
  features.forEach(f=>walk(f.geometry.coordinates));
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  // ViewBox maior e projeção centralizada para ocupar melhor a área disponível.
  const w=1100,h=820,pad=24,scale=Math.min((w-pad*2)/(maxX-minX),(h-pad*2)/(maxY-minY));
  const drawnW=(maxX-minX)*scale,drawnH=(maxY-minY)*scale;
  const offsetX=(w-drawnW)/2,offsetY=(h-drawnH)/2;
  const project=p=>[offsetX+(p[0]-minX)*scale,h-offsetY-(p[1]-minY)*scale];
  const numbers=rows.map(r=>r.value).sort((a,b)=>a-b),low=numbers[0],high=numbers[numbers.length-1];
  const getCode=f=>{const p=f.properties||{};const v=p.codarea??p.CD_MUN??p.id??p.codigo??p.geocodigo;return v===undefined?null:String(v).padStart(7,'0');};
  const pathFor=g=>{const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;return polygons.map(poly=>poly.map(ring=>ring.map((p,i)=>{const xy=project(p);return (i?'L':'M')+xy[0].toFixed(1)+','+xy[1].toFixed(1);}).join(' ')+' Z').join(' ')).join(' ');};
  const color=v=>v===undefined?'#dce6ed':high===low?'#159b91':(v-low)/(high-low)<.33?'#b9e4dc':(v-low)/(high-low)<.66?'#4bb5a7':'#087e78';
  const municipalityName=f=>f.properties?.nome||f.properties?.NM_MUN||f.properties?.name||'Município sem nome';
  return <div className="municipality-map-block">
    <label className="municipality-picker-label">Localizar município
      <select className="form-select" value={selected?.code||''} onChange={e=>{const feature=features.find(f=>getCode(f)===e.target.value);if(feature)onSelect({code:getCode(feature),name:municipalityName(feature),value:null});}}>
        <option value="">Selecione pelo nome…</option>
        {features.map((f,i)=><option key={getCode(f)||i} value={getCode(f)||''}>{municipalityName(f)}</option>)}
      </select>
    </label>
    <div className={mode3D?"municipality-map-wrap map-3d-stage":"municipality-map-wrap"}><svg className={mode3D?"municipality-map map-3d":"municipality-map"} viewBox={'0 0 '+w+' '+h} role="img" aria-label="Mapa municipal oficial, selecione um município">{features.map((f,i)=>{const code=getCode(f),value=values.get(String(code||'').slice(0,6)),name=municipalityName(f);return <path key={code||i} d={pathFor(f.geometry)} fill={color(value)} className={selected?.code===code?'municipality-shape selected':'municipality-shape'} stroke="#ffffff" strokeWidth="1.15" vectorEffect="non-scaling-stroke" onClick={()=>onSelect({code,name,value:value??null})}><title>{name+' · IBGE '+(code||'não identificado')+' · '+(value===undefined?'Sem dado':formatNumber(value))}</title></path>;})}</svg></div>
  </div>;
}

function exportRowsCsv(rows, filename) {
  if (!rows?.length) return;
  const headers=[...new Set(rows.flatMap(row=>Object.keys(row)))];
  const csv=[headers.join(';'),...rows.map(row=>headers.map(key=>{const value=row[key]??'';return '"'+String(typeof value==='object'?JSON.stringify(value):value).replace(/"/g,'""')+'"';}).join(';'))].join('\r\n');
  const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=filename;link.click();URL.revokeObjectURL(url);
}
function copyRowsCsv(rows) {
  const headers=[...new Set(rows.flatMap(row=>Object.keys(row)))];
  const csv=[headers.join(';'),...rows.map(row=>headers.map(key=>JSON.stringify(row[key]??'')).join(';'))].join('\n');
  navigator.clipboard?.writeText(csv);
}
function RateCalculator() {
  const [cases,setCases]=useState('');const [population,setPopulation]=useState('');const [base,setBase]=useState('100000');const [rate,setRate]=useState(null);
  function calculate(){const n=Number(cases),p=Number(population);setRate(cases!==''&&population!==''&&Number.isFinite(n)&&Number.isFinite(p)&&n>=0&&p>0?n/p*Number(base):null);}
  return <><div className="rate-grid"><label>Notificações hipotéticas<input className="form-control" type="number" min="0" value={cases} onChange={e=>setCases(e.target.value)} placeholder="Ex.: 120"/></label><label>População compatível hipotética<input className="form-control" type="number" min="1" value={population} onChange={e=>setPopulation(e.target.value)} placeholder="Ex.: 100000"/></label><label>Base da taxa<select className="form-select" value={base} onChange={e=>setBase(e.target.value)}><option value="1000">Por mil habitantes</option><option value="10000">Por 10 mil habitantes</option><option value="100000">Por 100 mil habitantes</option></select></label></div><button className="btn btn-outline-primary mt-3" onClick={calculate}>Calcular exemplo</button><p className="formula-note">Fórmula: notificações ÷ população compatível × base. {rate===null?'Sem denominador, não há taxa.':'Resultado hipotético: '+rate.toLocaleString('pt-BR',{maximumFractionDigits:2})+' por '+Number(base).toLocaleString('pt-BR')+' habitantes.'}</p></>;
}

function StatCard({label,value,detail,icon}) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><strong>{value}</strong><small>{detail}</small></div>;
}
function Loading() { return <div className="loading-state"><div className="spinner-border spinner-border-sm text-primary" role="status"/><span>Carregando informações…</span></div>; }
function EmptyState({text}) { return <div className="empty-state"><span>⌁</span><p>{text}</p></div>; }

export default App;