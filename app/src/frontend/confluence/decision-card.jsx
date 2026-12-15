import React,{useEffect,useState} from 'react';
import ForgeReconciler,{Text,Heading,Stack,Lozenge,Button,SectionMessage,Spinner} from '@forge/react';
import {invoke} from '@forge/bridge';
const appearance={VALID:'success',DRIFTED:'removed',AT_RISK:'moved',UNKNOWN:'default'};
function App(){
 const [result,setResult]=useState(null),[loading,setLoading]=useState(true);
 async function refresh(){setLoading(true);setResult(null);try{setResult(await invoke('listDecisionCards'));}catch{setResult({ok:false,error:{message:'Decision records unavailable.'}});}finally{setLoading(false);}}
 useEffect(()=>{refresh();},[]);
 return <Stack space="space.200">
  <Heading size="medium">Decision Drift — Decision Health</Heading>
  <Text>Stored evaluations for your own authorized decisions. Refresh reads stored data; it does not run an evaluation.</Text>
  <Button onClick={refresh} isDisabled={loading}>Refresh</Button>
  {loading?<Spinner/>:!result?.ok?<SectionMessage appearance="warning" title="Records unavailable"><Text>{result?.error?.message??'Unable to read decision records.'}</Text></SectionMessage>:result.data.length===0?<Text>No decisions in your workspace. Create decisions in Jira first.</Text>:result.data.map(d=><Stack key={d.id} space="space.100">
   <Heading size="small">{d.title}</Heading><Lozenge appearance={appearance[d.status]??'default'}>{d.status}</Lozenge>
   <Text>Direct health: {d.healthScore==null?'Unknown':`${d.healthScore}/100`}</Text>
   {d.assumptions.map((a,i)=><Text key={i}>{a.issueKey}: {a.operator} {a.expectedValue} | Observed: {a.lastObservedValue??'Unknown'} | {a.status}</Text>)}
   {d.riskSourceTitles.length>0?<Text>Upstream risk: {d.riskSourceTitles.join(', ')}</Text>:null}
   <Text>Evaluated: {d.updatedAt}</Text>
  </Stack>)}
 </Stack>;
}
ForgeReconciler.render(<React.StrictMode><App/></React.StrictMode>);
