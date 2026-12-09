# LangGraph agent (generated)

```mermaid
%%{init: {'flowchart': {'curve': 'linear'}}}%%
graph TD;
	__start__([<p>__start__</p>]):::first
	route_question(route_question)
	respond_non_kb(respond_non_kb)
	retrieve(retrieve)
	validate_retrieval(validate_retrieval)
	rewrite_query(rewrite_query)
	generate_answer(generate_answer)
	verify_citations(verify_citations)
	refuse(refuse)
	__end__([<p>__end__</p>]):::last
	__start__ --> route_question;
	generate_answer --> verify_citations;
	refuse --> __end__;
	respond_non_kb --> __end__;
	retrieve --> validate_retrieval;
	rewrite_query --> retrieve;
	route_question -.-> respond_non_kb;
	route_question -.-> retrieve;
	route_question -.-> validate_retrieval;
	route_question -.-> rewrite_query;
	route_question -.-> generate_answer;
	route_question -.-> verify_citations;
	route_question -.-> refuse;
	route_question -.-> __end__;
	validate_retrieval -.-> route_question;
	validate_retrieval -.-> respond_non_kb;
	validate_retrieval -.-> retrieve;
	validate_retrieval -.-> rewrite_query;
	validate_retrieval -.-> generate_answer;
	validate_retrieval -.-> verify_citations;
	validate_retrieval -.-> refuse;
	validate_retrieval -.-> __end__;
	verify_citations -.-> route_question;
	verify_citations -.-> respond_non_kb;
	verify_citations -.-> retrieve;
	verify_citations -.-> validate_retrieval;
	verify_citations -.-> rewrite_query;
	verify_citations -.-> generate_answer;
	verify_citations -.-> refuse;
	verify_citations -.-> __end__;
	classDef default fill:#f2f0ff,line-height:1.2;
	classDef first fill-opacity:0;
	classDef last fill:#bfb6fc;

```
